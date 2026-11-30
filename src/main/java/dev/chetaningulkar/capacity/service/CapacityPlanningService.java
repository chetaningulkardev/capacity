package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.ActivityType;
import dev.chetaningulkar.capacity.model.CapacityScenario;
import dev.chetaningulkar.capacity.model.ScenarioComparison;
import dev.chetaningulkar.capacity.model.DailyCapacityOverride;
import dev.chetaningulkar.capacity.model.Member;
import dev.chetaningulkar.capacity.model.MemberActivity;
import dev.chetaningulkar.capacity.model.MemberCapacity;
import dev.chetaningulkar.capacity.model.ReservedHours;
import dev.chetaningulkar.capacity.model.Sprint;
import dev.chetaningulkar.capacity.model.SprintCapacity;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * The single place where sprint capacity is calculated.
 *
 * <pre>
 *   gross      = workingDays × hoursPerDay × allocation, adjusted by any daily overrides
 *   deductions = leave + training + ceremonies + public holidays + reserved hours
 *   net        = max(0, gross − deductions)
 *   effective  = net × focusFactor
 * </pre>
 *
 * Capacity is always derived on read and never stored, so a change to the formula or to
 * any underlying input is reflected immediately and historically.
 */
@Service
public class CapacityPlanningService {

    public static final double DEFAULT_FOCUS_FACTOR = 0.85;

    private final PlanningDataService dataService;
    private final HolidayService holidayService;
    private final CapacityAdjustmentService adjustmentService;
    private final TeamAccessService teamAccessService;
    private final TeamSettingsService teamSettingsService;

    public CapacityPlanningService(PlanningDataService dataService,
                                   HolidayService holidayService,
                                   CapacityAdjustmentService adjustmentService,
                                   TeamAccessService teamAccessService,
                                   TeamSettingsService teamSettingsService) {
        this.dataService = dataService;
        this.holidayService = holidayService;
        this.adjustmentService = adjustmentService;
        this.teamSettingsService = teamSettingsService;
        this.teamAccessService = teamAccessService;
    }

    @Transactional(readOnly = true)
    public SprintCapacity calculateSprintCapacity(long sprintId) {
        return calculateSprintCapacity(sprintId, new CapacityScenario(null, null, null, null));
    }

    /**
     * The same calculation with a hypothetical change applied (story 7.2).
     *
     * Deliberately the same method rather than a parallel one. The moment a scenario has
     * its own arithmetic it drifts from the real formula, and the answer a planner trusts
     * least is the one that disagrees with the sprint they are looking at. A scenario is
     * an adjustment to the *inputs*; everything after that is untouched.
     *
     * Nothing is written. The scenario exists for the length of the request.
     */
    public SprintCapacity calculateSprintCapacity(long sprintId, CapacityScenario scenario) {
        Sprint sprint = requireSprint(sprintId);
        List<Member> teamMembers = new ArrayList<>(dataService.getMembersByTeam(sprint.teamId()));

        if (!scenario.absentMembers().isEmpty()) {
            teamMembers.removeIf(member -> scenario.absentMembers().contains(member.id()));
        }
        for (CapacityScenario.HypotheticalMember extra : scenario.extraMembers()) {
            // Negative ids so a hypothetical person can never be confused with a real row,
            // in this response or in anything a client does with it.
            long syntheticId = -(teamMembers.size() + 1L);
            teamMembers.add(new Member(syntheticId, sprint.teamId(), extra.name(),
                    extra.allocationPercent(), null, null));
        }
        List<MemberActivity> sprintActivities = dataService.getActivitiesForSprint(sprintId);
        double ceremonyHours = dataService.getCeremoniesForSprint(sprintId).stream()
                .mapToDouble(ceremony -> ceremony.hoursPerMember())
                .sum();

        Map<Long, Double> extraLeaveByMember = scenario.extraLeave().stream()
                .collect(Collectors.toMap(CapacityScenario.LeaveChange::memberId,
                        CapacityScenario.LeaveChange::hours, Double::sum));

        Map<Long, Double> reservedByMember = adjustmentService.listReservedHours(sprintId).stream()
                .collect(Collectors.toMap(ReservedHours::memberId, ReservedHours::hours, Double::sum));
        Map<Long, List<DailyCapacityOverride>> overridesByMember = adjustmentService.listOverrides(sprintId).stream()
                .collect(Collectors.groupingBy(DailyCapacityOverride::memberId,
                        Collectors.collectingAndThen(Collectors.toList(), Function.identity())));

        // Public holidays remove a whole working day from every member of the team,
        // scaled by that member's allocation.
        long holidayCount = holidayService.countWorkingDayHolidays(
                sprint.teamId(), sprint.startDate(), sprint.endDate());

        double focusFactor = scenario.focusFactor() == null ? sprint.focusFactor() : scenario.focusFactor();

        List<MemberCapacity> memberCapacities = new ArrayList<>();
        double totalGross = 0.0;
        double totalNet = 0.0;
        double totalEffective = 0.0;

        for (Member member : teamMembers) {
            double gross = grossHoursFor(member, sprint, overridesByMember.get(member.id()));
            double leaveHours = sprintActivities.stream()
                    .filter(activity -> activity.memberId() == member.id() && activity.type() == ActivityType.LEAVE)
                    .mapToDouble(MemberActivity::hours)
                    .sum();
            double trainingHours = sprintActivities.stream()
                    .filter(activity -> activity.memberId() == member.id() && activity.type() == ActivityType.TRAINING)
                    .mapToDouble(MemberActivity::hours)
                    .sum();
            leaveHours += extraLeaveByMember.getOrDefault(member.id(), 0.0);
            double holidayHours = holidayCount * sprint.hoursPerDay() * member.allocationPercent();
            double reservedHours = reservedByMember.getOrDefault(member.id(), 0.0);

            double net = Math.max(0.0,
                    gross - leaveHours - trainingHours - ceremonyHours - holidayHours - reservedHours);
            double effective = net * focusFactor;

            // Totals accumulate the same rounded figures the rows display, so a planner
            // adding up the column always arrives at the reported total.
            double roundedGross = Rounding.to2dp(gross);
            double roundedNet = Rounding.to2dp(net);
            double roundedEffective = Rounding.to2dp(effective);

            memberCapacities.add(new MemberCapacity(
                    member.id(),
                    member.name(),
                    roundedGross,
                    Rounding.to2dp(leaveHours),
                    Rounding.to2dp(trainingHours),
                    Rounding.to2dp(ceremonyHours),
                    Rounding.to2dp(holidayHours),
                    Rounding.to2dp(reservedHours),
                    roundedNet,
                    roundedEffective
            ));

            totalGross += roundedGross;
            totalNet += roundedNet;
            totalEffective += roundedEffective;
        }

        return new SprintCapacity(
                sprint.id(),
                sprint.name(),
                focusFactor,
                Rounding.to2dp(totalGross),
                Rounding.to2dp(totalNet),
                Rounding.to2dp(totalEffective),
                memberCapacities
        );
    }

    /**
     * A sprint's real capacity beside its hypothetical one (story 7.2).
     *
     * Both are computed here rather than letting the client hold the baseline from an
     * earlier call: a cached baseline eventually compares against a plan that has since
     * changed, and the stale difference reads as the effect of the scenario.
     */
    public ScenarioComparison compareScenario(long sprintId, CapacityScenario scenario) {
        SprintCapacity baseline = calculateSprintCapacity(sprintId);
        SprintCapacity projected = scenario.isEmpty()
                ? baseline
                : calculateSprintCapacity(sprintId, scenario);

        double hoursPerPoint = teamSettingsService
                .get(requireSprint(sprintId).teamId())
                .hoursPerPoint();
        double deltaHours = projected.totalEffectiveHours() - baseline.totalEffectiveHours();

        return new ScenarioComparison(
                baseline,
                projected,
                Rounding.to2dp(deltaHours),
                // Reported in points as well as hours because that is the unit a team
                // commits in; "you lose 27 hours" needs converting before it means anything.
                Rounding.to2dp(hoursPerPoint > 0 ? deltaHours / hoursPerPoint : 0.0));
    }

    /**
     * Gross hours for one member, honouring any per-day overrides.
     *
     * An override replaces the sprint's standard hours for that one day, so each one
     * contributes its difference from the standard day rather than being added on top.
     * Without this the Daily Capacity grid would remain what it was: a screen that
     * changed no real number.
     */
    private double grossHoursFor(Member member, Sprint sprint, List<DailyCapacityOverride> overrides) {
        double base = sprint.workingDays() * sprint.hoursPerDay() * member.allocationPercent();
        if (overrides == null || overrides.isEmpty()) {
            return base;
        }
        double adjustment = overrides.stream()
                .mapToDouble(override -> (override.hours() - sprint.hoursPerDay()) * member.allocationPercent())
                .sum();
        return Math.max(0.0, base + adjustment);
    }

    /**
     * These three are the guards every controller calls before doing anything.
     *
     * Existence is checked first, then access, so the caller is told which problem they
     * actually have: a 404 for a sprint that is not there, a 403 for one belonging to a
     * team they cannot reach. Collapsing both into 404 would hide permission errors as
     * typos, and the user would go looking for the wrong thing.
     */
    public Sprint requireSprint(long sprintId) {
        Sprint sprint = dataService.getSprint(sprintId);
        if (sprint == null) {
            throw NotFound.sprint(sprintId);
        }
        teamAccessService.requireAccess(sprint.teamId());
        return sprint;
    }

    public void requireTeam(long teamId) {
        if (dataService.getTeam(teamId) == null) {
            throw NotFound.team(teamId);
        }
        teamAccessService.requireAccess(teamId);
    }

    public Member requireMember(long memberId) {
        Member member = dataService.getMember(memberId);
        if (member == null) {
            throw NotFound.member(memberId);
        }
        teamAccessService.requireAccess(member.teamId());
        return member;
    }
}
