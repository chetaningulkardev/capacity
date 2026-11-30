package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.api.dto.LeaveTodayRow;
import dev.chetaningulkar.capacity.model.ActivityType;
import dev.chetaningulkar.capacity.model.Ceremony;
import dev.chetaningulkar.capacity.model.Member;
import dev.chetaningulkar.capacity.model.MemberActivity;
import dev.chetaningulkar.capacity.model.Sprint;
import dev.chetaningulkar.capacity.model.SprintStatus;
import dev.chetaningulkar.capacity.model.Team;
import dev.chetaningulkar.capacity.persistence.entity.CeremonyEntity;
import dev.chetaningulkar.capacity.persistence.entity.MemberActivityEntity;
import dev.chetaningulkar.capacity.persistence.entity.MemberEntity;
import dev.chetaningulkar.capacity.persistence.entity.SprintEntity;
import dev.chetaningulkar.capacity.persistence.entity.TeamEntity;
import dev.chetaningulkar.capacity.persistence.repository.BurndownPointRepository;
import dev.chetaningulkar.capacity.persistence.repository.CeremonyRepository;
import dev.chetaningulkar.capacity.persistence.repository.DailyCapacityOverrideRepository;
import dev.chetaningulkar.capacity.persistence.repository.MemberActivityRepository;
import dev.chetaningulkar.capacity.persistence.repository.MemberRepository;
import dev.chetaningulkar.capacity.persistence.repository.PublicHolidayRepository;
import dev.chetaningulkar.capacity.persistence.repository.RetroActionRepository;
import dev.chetaningulkar.capacity.persistence.repository.ReservedHoursRepository;
import dev.chetaningulkar.capacity.persistence.repository.RiskRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintCommitmentRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintRepository;
import dev.chetaningulkar.capacity.persistence.repository.StoryRepository;
import dev.chetaningulkar.capacity.persistence.repository.TeamRepository;
import dev.chetaningulkar.capacity.persistence.repository.TeamSettingsRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

@Service
@Transactional
public class PlanningDataService {

    private final TeamRepository teamRepository;
    private final MemberRepository memberRepository;
    private final SprintRepository sprintRepository;
    private final MemberActivityRepository memberActivityRepository;
    private final CeremonyRepository ceremonyRepository;
    private final RiskRepository riskRepository;
    private final RetroActionRepository retroActionRepository;
    private final PublicHolidayRepository publicHolidayRepository;
    private final StoryRepository storyRepository;
    private final ReservedHoursRepository reservedHoursRepository;
    private final DailyCapacityOverrideRepository dailyCapacityOverrideRepository;
    private final BurndownPointRepository burndownPointRepository;
    private final SprintCommitmentRepository sprintCommitmentRepository;
    private final TeamSettingsRepository teamSettingsRepository;
    private final AuditService auditService;
    private final TeamAccessService teamAccessService;
    private final WorkspaceService workspaceService;

    public PlanningDataService(
            WorkspaceService workspaceService,
            TeamRepository teamRepository,
            MemberRepository memberRepository,
            SprintRepository sprintRepository,
            MemberActivityRepository memberActivityRepository,
            CeremonyRepository ceremonyRepository,
            RiskRepository riskRepository,
            RetroActionRepository retroActionRepository,
            PublicHolidayRepository publicHolidayRepository,
            StoryRepository storyRepository,
            ReservedHoursRepository reservedHoursRepository,
            DailyCapacityOverrideRepository dailyCapacityOverrideRepository,
            BurndownPointRepository burndownPointRepository,
            SprintCommitmentRepository sprintCommitmentRepository,
            TeamSettingsRepository teamSettingsRepository,
            AuditService auditService,
            TeamAccessService teamAccessService
    ) {
        this.auditService = auditService;
        this.teamAccessService = teamAccessService;
        this.workspaceService = workspaceService;
        this.reservedHoursRepository = reservedHoursRepository;
        this.dailyCapacityOverrideRepository = dailyCapacityOverrideRepository;
        this.burndownPointRepository = burndownPointRepository;
        this.sprintCommitmentRepository = sprintCommitmentRepository;
        this.teamSettingsRepository = teamSettingsRepository;
        this.riskRepository = riskRepository;
        this.retroActionRepository = retroActionRepository;
        this.publicHolidayRepository = publicHolidayRepository;
        this.storyRepository = storyRepository;
        this.teamRepository = teamRepository;
        this.memberRepository = memberRepository;
        this.sprintRepository = sprintRepository;
        this.memberActivityRepository = memberActivityRepository;
        this.ceremonyRepository = ceremonyRepository;
    }

    public Team saveTeam(String name) {
        String trimmed = normalizeRequiredName(name, "Team name");
        requireUniqueTeamName(trimmed, null);
        TeamEntity entity = new TeamEntity();
        entity.setName(trimmed);
        // From who is asking, never from the request. A workspace id in a body would make
        // creating a team inside another tenant a one-field attack.
        entity.setWorkspace(workspaceService.currentWorkspace());
        TeamEntity saved = teamRepository.save(entity);
        auditService.record("TEAM_CREATED", "Team", saved.getId(), "name=" + saved.getName());
        return new Team(saved.getId(), saved.getName());
    }

    /**
     * Lists only the teams the caller may reach.
     *
     * Two filters, and they are not the same thing. The workspace filter is the tenant
     * boundary and applies to everybody; the accessible-ids filter is the per-user team
     * scope from story 5.4, which an unrestricted user skips. A workspace administrator is
     * unrestricted *within their workspace* — dropping the first filter for them would
     * hand them every other tenant's teams.
     */
    @Transactional(readOnly = true)
    public List<Team> getTeams() {
        Set<Long> accessible = teamAccessService.accessibleTeamIds();
        Long workspaceId = teamAccessService.currentWorkspaceId();
        return teamRepository.findAll().stream()
                .filter(team -> workspaceId == null || team.getWorkspace().getId().equals(workspaceId))
                .filter(team -> accessible == null || accessible.contains(team.getId()))
                .sorted((a, b) -> Long.compare(a.getId(), b.getId()))
                .map(team -> new Team(team.getId(), team.getName()))
                .toList();
    }

    public Member saveMember(long teamId, String name, double allocationPercent) {
        return saveMember(teamId, name, allocationPercent, null, null);
    }

    public Member saveMember(long teamId, String name, double allocationPercent, String role, String skills) {
        TeamEntity team = requireTeamEntity(teamId);
        validateAllocationPercent(allocationPercent);
        MemberEntity member = new MemberEntity();
        member.setTeam(team);
        member.setName(normalizeRequiredName(name, "Member name"));
        member.setAllocationPercent(allocationPercent);
        member.setRole(normalizeOptional(role));
        member.setSkills(normalizeOptional(skills));
        MemberEntity saved = memberRepository.save(member);
        auditService.record("MEMBER_CREATED", "Member", saved.getId(),
                "name=" + saved.getName() + " team=" + team.getId());
        return toMember(saved);
    }

    @Transactional(readOnly = true)
    public List<Member> getMembersByTeam(long teamId) {
        return memberRepository.findByTeamIdOrderByIdAsc(teamId).stream()
                .map(this::toMember)
                .toList();
    }

    public Sprint saveSprint(Sprint sprint) {
        if (sprint == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Sprint is required");
        }
        TeamEntity team = requireTeamEntity(sprint.teamId());
        String name = normalizeRequiredName(sprint.name(), "Sprint name");
        validateSprintDates(sprint.startDate(), sprint.endDate());
        validateWorkingDays(sprint.workingDays());
        validateHoursPerDay(sprint.hoursPerDay());
        validateFocusFactor(sprint.focusFactor());
        SprintEntity entity = new SprintEntity();
        entity.setTeam(team);
        entity.setName(name);
        entity.setStartDate(sprint.startDate());
        entity.setEndDate(sprint.endDate());
        entity.setWorkingDays(sprint.workingDays());
        entity.setHoursPerDay(sprint.hoursPerDay());
        entity.setFocusFactor(sprint.focusFactor());
        entity.setGoal(normalizeGoal(sprint.goal()));
        entity.setStatus(sprint.status() == null ? SprintStatus.PLANNING : sprint.status());
        SprintEntity savedSprint = sprintRepository.save(entity);
        auditService.record("SPRINT_CREATED", "Sprint", savedSprint.getId(),
                "name=" + savedSprint.getName() + " team=" + team.getId());
        return toSprint(savedSprint);
    }

    @Transactional(readOnly = true)
    public List<Sprint> getSprintsByTeam(long teamId) {
        return sprintRepository.findByTeamIdOrderByIdAsc(teamId).stream()
                .map(this::toSprint)
                .toList();
    }

    @Transactional(readOnly = true)
    public Sprint getSprint(long id) {
        return sprintRepository.findById(id).map(this::toSprint).orElse(null);
    }

    @Transactional(readOnly = true)
    public Team getTeam(long id) {
        return teamRepository.findById(id).map(team -> new Team(team.getId(), team.getName())).orElse(null);
    }

    @Transactional(readOnly = true)
    public Member getMember(long id) {
        return memberRepository.findById(id).map(this::toMember).orElse(null);
    }

    /**
     * Records leave or training for a member.
     *
     * The rules live here rather than in the controller so they hold for every caller: the
     * member must belong to the sprint's team, and the date must be a working day inside
     * the sprint window — otherwise the deduction would be attributed to a day the sprint
     * never planned to use.
     */
    public void addMemberActivity(long memberId, long sprintId, ActivityType type, double hours, LocalDate activityDate) {
        SprintEntity sprint = requireSprintEntity(sprintId);
        MemberEntity member = requireMemberEntity(memberId);
        validateActivity(member, sprint, hours, activityDate);

        MemberActivityEntity activity = new MemberActivityEntity();
        activity.setMember(member);
        activity.setSprint(sprint);
        activity.setType(type);
        activity.setHours(hours);
        activity.setActivityDate(activityDate);
        MemberActivityEntity savedActivity = memberActivityRepository.save(activity);
        auditService.record(type + "_LOGGED", "Sprint", sprintId,
                "member=" + member.getName() + " hours=" + hours + " date=" + activityDate
                        + " activityId=" + savedActivity.getId());
    }

    @Transactional(readOnly = true)
    public List<MemberActivity> getActivitiesForSprint(long sprintId) {
        return memberActivityRepository.findBySprintId(sprintId).stream()
                .map(activity -> new MemberActivity(
                        activity.getId(),
                        activity.getMember().getId(),
                        activity.getSprint().getId(),
                        activity.getType(),
                        activity.getHours(),
                        activity.getActivityDate()
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<LeaveTodayRow> getLeaveRowsByDate(LocalDate date) {
        return memberActivityRepository.findByTypeAndActivityDate(ActivityType.LEAVE, date).stream()
                .map(activity -> new LeaveTodayRow(
                        activity.getSprint().getTeam().getId(),
                        activity.getSprint().getTeam().getName(),
                        activity.getMember().getId(),
                        activity.getMember().getName(),
                        activity.getSprint().getId(),
                        activity.getSprint().getName(),
                        activity.getHours(),
                        date.toString()
                ))
                .sorted((a, b) -> {
                    int teamCmp = a.teamName().compareToIgnoreCase(b.teamName());
                    if (teamCmp != 0) return teamCmp;
                    return a.memberName().compareToIgnoreCase(b.memberName());
                })
                .toList();
    }

    public Ceremony addCeremony(long sprintId, String name, double hoursPerMember) {
        SprintEntity sprint = requireSprintEntity(sprintId);
        CeremonyEntity ceremony = new CeremonyEntity();
        ceremony.setSprint(sprint);
        ceremony.setName(name);
        ceremony.setHoursPerMember(hoursPerMember);
        CeremonyEntity saved = ceremonyRepository.save(ceremony);
        auditService.record("CEREMONY_ADDED", "Sprint", sprintId,
                "name=" + saved.getName() + " hoursPerMember=" + saved.getHoursPerMember());
        return new Ceremony(saved.getId(), saved.getSprint().getId(), saved.getName(), saved.getHoursPerMember());
    }

    @Transactional(readOnly = true)
    public List<Ceremony> getCeremoniesForSprint(long sprintId) {
        return ceremonyRepository.findBySprintId(sprintId).stream()
                .map(ceremony -> new Ceremony(
                        ceremony.getId(),
                        ceremony.getSprint().getId(),
                        ceremony.getName(),
                        ceremony.getHoursPerMember()
                ))
                .toList();
    }

    // ============= UPDATE OPERATIONS =============

    public Team updateTeam(long teamId, String name) {
        TeamEntity entity = requireTeamEntity(teamId);
        String trimmed = normalizeRequiredName(name, "Team name");
        requireUniqueTeamName(trimmed, teamId);
        entity.setName(trimmed);
        TeamEntity saved = teamRepository.save(entity);
        auditService.record("TEAM_UPDATED", "Team", saved.getId(), "name=" + saved.getName());
        return new Team(saved.getId(), saved.getName());
    }

    public Member updateMember(long memberId, String name, double allocationPercent) {
        return updateMember(memberId, name, allocationPercent, null, null);
    }

    public Member updateMember(long memberId, String name, double allocationPercent, String role, String skills) {
        MemberEntity entity = requireMemberEntity(memberId);
        validateAllocationPercent(allocationPercent);
        entity.setName(normalizeRequiredName(name, "Member name"));
        entity.setAllocationPercent(allocationPercent);
        entity.setRole(normalizeOptional(role));
        entity.setSkills(normalizeOptional(skills));
        MemberEntity saved = memberRepository.save(entity);
        auditService.record("MEMBER_UPDATED", "Member", saved.getId(),
                "name=" + saved.getName() + " allocation=" + saved.getAllocationPercent());
        return toMember(saved);
    }

    public Sprint updateSprint(long sprintId, String name, LocalDate startDate, LocalDate endDate,
                               int workingDays, double hoursPerDay, double focusFactor) {
        return updateSprint(sprintId, name, startDate, endDate, workingDays, hoursPerDay, focusFactor,
                null, null, null);
    }

    public Sprint updateSprint(long sprintId, String name, LocalDate startDate, LocalDate endDate,
                               int workingDays, double hoursPerDay, double focusFactor,
                               String goal, SprintStatus status) {
        return updateSprint(sprintId, name, startDate, endDate, workingDays, hoursPerDay, focusFactor,
                goal, status, null);
    }

    /**
     * Updates a sprint.
     *
     * {@code goal} and {@code status} are optional: a caller that does not send them keeps
     * whatever is already stored, so a form that only edits the dates cannot silently wipe
     * the goal the team agreed on.
     */
    public Sprint updateSprint(long sprintId, String name, LocalDate startDate, LocalDate endDate,
                               int workingDays, double hoursPerDay, double focusFactor,
                               String goal, SprintStatus status, Long expectedVersion) {
        SprintEntity entity = requireSprintEntity(sprintId);
        ConcurrencyGuard.requireCurrentVersion(expectedVersion, entity.getVersion(), "sprint");
        validateSprintDates(startDate, endDate);
        validateWorkingDays(workingDays);
        validateHoursPerDay(hoursPerDay);
        validateFocusFactor(focusFactor);
        requireActivitiesInsideWindow(sprintId, startDate, endDate);
        entity.setName(normalizeRequiredName(name, "Sprint name"));
        entity.setStartDate(startDate);
        entity.setEndDate(endDate);
        entity.setWorkingDays(workingDays);
        entity.setHoursPerDay(hoursPerDay);
        entity.setFocusFactor(focusFactor);
        if (goal != null) {
            entity.setGoal(normalizeGoal(goal));
        }
        if (status != null) {
            entity.setStatus(status);
        }
        SprintEntity saved = sprintRepository.save(entity);
        auditService.record("SPRINT_UPDATED", "Sprint", saved.getId(),
                "name=" + saved.getName() + " status=" + saved.getStatus());
        return toSprint(saved);
    }

    /** Trims optional free text and stores an empty value as {@code null} rather than "". */
    private String normalizeOptional(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private String normalizeGoal(String raw) {
        String trimmed = normalizeOptional(raw);
        if (trimmed != null && trimmed.length() > 1000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Sprint goal must be 1000 characters or fewer");
        }
        return trimmed;
    }

    /**
     * Activities are only accepted on working days inside the sprint window, so moving the
     * window has to keep that true. Without this check the leave already booked would sit
     * outside the sprint and still be deducted from its capacity.
     */
    private void requireActivitiesInsideWindow(long sprintId, LocalDate startDate, LocalDate endDate) {
        List<LocalDate> orphaned = memberActivityRepository.findBySprintId(sprintId).stream()
                .map(MemberActivityEntity::getActivityDate)
                .filter(date -> date != null && (date.isBefore(startDate) || date.isAfter(endDate)))
                .distinct()
                .sorted()
                .toList();
        if (!orphaned.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Sprint dates would leave logged leave or training outside the sprint: " + orphaned
                            + ". Remove those entries first.");
        }
    }

    // ============= DELETE OPERATIONS =============

    public void deleteTeam(long teamId) {
        TeamEntity team = requireTeamEntity(teamId);
        List<SprintEntity> sprints = sprintRepository.findByTeamIdOrderByIdAsc(teamId);
        for (SprintEntity sprint : sprints) {
            memberActivityRepository.findBySprintId(sprint.getId()).forEach(memberActivityRepository::delete);
            ceremonyRepository.findBySprintId(sprint.getId()).forEach(ceremonyRepository::delete);
            riskRepository.deleteBySprintId(sprint.getId());
            retroActionRepository.deleteBySprintId(sprint.getId());
            storyRepository.deleteBySprintId(sprint.getId());
            deleteSprintPlanningData(sprint.getId());
        }
        sprintRepository.deleteAll(sprints);
        teamSettingsRepository.deleteByTeamId(teamId);
        publicHolidayRepository.deleteByTeamId(teamId);
        memberRepository.deleteAll(memberRepository.findByTeamIdOrderByIdAsc(teamId));
        teamRepository.delete(team);
        auditService.record("TEAM_DELETED", "Team", teamId, "name=" + team.getName());
    }

    public void deleteMember(long memberId) {
        MemberEntity member = requireMemberEntity(memberId);
        memberActivityRepository.findByMemberId(memberId).forEach(memberActivityRepository::delete);
        // Unassign rather than delete: losing a person must not silently reduce the
        // sprint's committed points.
        storyRepository.unassignMember(memberId);
        // Reserved hours and daily overrides are meaningless without the person they
        // describe, and their foreign keys would block the delete otherwise.
        reservedHoursRepository.deleteByMemberId(memberId);
        dailyCapacityOverrideRepository.deleteByMemberId(memberId);
        memberRepository.delete(member);
        auditService.record("MEMBER_DELETED", "Member", memberId, "name=" + member.getName());
    }

    public void deleteSprint(long sprintId) {
        SprintEntity sprint = requireSprintEntity(sprintId);
        memberActivityRepository.findBySprintId(sprintId).forEach(memberActivityRepository::delete);
        ceremonyRepository.findBySprintId(sprintId).forEach(ceremonyRepository::delete);
        riskRepository.deleteBySprintId(sprintId);
        retroActionRepository.deleteBySprintId(sprintId);
        storyRepository.deleteBySprintId(sprintId);
        deleteSprintPlanningData(sprintId);
        sprintRepository.delete(sprint);
        auditService.record("SPRINT_DELETED", "Sprint", sprintId, "name=" + sprint.getName());
    }

    /**
     * Removes the planning data hanging off a sprint.
     *
     * Each of these tables has a foreign key to {@code sprints}, so leaving any of them
     * behind turns a delete into a constraint violation the user cannot interpret.
     */
    private void deleteSprintPlanningData(long sprintId) {
        reservedHoursRepository.deleteBySprintId(sprintId);
        dailyCapacityOverrideRepository.deleteBySprintId(sprintId);
        burndownPointRepository.deleteBySprintId(sprintId);
        sprintCommitmentRepository.deleteBySprintId(sprintId);
    }

    public void deleteCeremony(long ceremonyId) {
        ceremonyRepository.findById(ceremonyId).ifPresent(ceremony -> {
            long sprintId = ceremony.getSprint().getId();
            ceremonyRepository.delete(ceremony);
            auditService.record("CEREMONY_DELETED", "Sprint", sprintId, "name=" + ceremony.getName());
        });
    }

    public void deleteActivity(long activityId) {
        memberActivityRepository.findById(activityId).ifPresent(activity -> {
            long sprintId = activity.getSprint().getId();
            String memberName = activity.getMember().getName();
            memberActivityRepository.delete(activity);
            auditService.record(activity.getType() + "_DELETED", "Sprint", sprintId,
                    "member=" + memberName + " activityId=" + activityId);
        });
    }

    /**
     * Resolves a team and confirms the caller may reach it.
     *
     * Every team-scoped operation in this service already funnels through here, so this
     * is the one place the check has to live — a per-method check is a per-method chance
     * to forget.
     */
    private TeamEntity requireTeamEntity(long teamId) {
        TeamEntity team = teamRepository.findById(teamId)
                .orElseThrow(() -> NotFound.team(teamId));
        teamAccessService.requireAccess(teamId);
        return team;
    }

    private String normalizeRequiredName(String raw, String label) {
        if (raw == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " is required");
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, label + " is required");
        }
        return trimmed;
    }

    private void validateAllocationPercent(double allocationPercent) {
        if (allocationPercent < 0.0 || allocationPercent > 1.0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Allocation percent must be between 0.0 and 1.0");
        }
    }

    private void validateActivity(MemberEntity member, SprintEntity sprint, double hours, LocalDate date) {
        if (!member.getTeam().getId().equals(sprint.getTeam().getId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Member does not belong to the sprint team");
        }
        if (hours <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Activity hours must be greater than zero");
        }
        if (date == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Activity date is required");
        }
        if (date.isBefore(sprint.getStartDate()) || date.isAfter(sprint.getEndDate())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Activity date must be inside the sprint date range");
        }
        if (date.getDayOfWeek().getValue() >= 6) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Activity date cannot be on a weekend");
        }
        // Capacity already deducts a full day for a public holiday. Booking leave on top of
        // it would deduct the same day twice and understate the team's real capacity.
        if (publicHolidayRepository.existsByTeamIdAndDate(sprint.getTeam().getId(), date)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Activity date is a public holiday and is already deducted");
        }
        validateDailyHours(member, sprint, hours, date);
    }

    /**
     * Nobody can lose more hours in a day than the sprint plans for one, however many
     * entries are logged. The day is counted across every sprint, because overlapping
     * sprint windows would otherwise let the same person be booked twice for it.
     */
    private void validateDailyHours(MemberEntity member, SprintEntity sprint, double hours, LocalDate date) {
        double alreadyBooked = memberActivityRepository
                .findByMemberIdAndActivityDate(member.getId(), date).stream()
                .mapToDouble(MemberActivityEntity::getHours)
                .sum();
        if (alreadyBooked + hours > sprint.getHoursPerDay()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Total activity hours for %s cannot exceed %s hours a day".formatted(date, sprint.getHoursPerDay()));
        }
    }

    private void validateSprintDates(LocalDate startDate, LocalDate endDate) {
        if (startDate == null || endDate == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Sprint start and end dates are required");
        }
        if (endDate.isBefore(startDate)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Sprint end date must be on or after start date");
        }
    }

    private void validateWorkingDays(int workingDays) {
        if (workingDays < 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Working days must be at least 1");
        }
    }

    private void validateHoursPerDay(double hoursPerDay) {
        if (hoursPerDay < 1.0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Hours per day must be at least 1.0");
        }
    }

    private void validateFocusFactor(double focusFactor) {
        if (focusFactor < 0.1 || focusFactor > 1.0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Focus factor must be between 0.1 and 1.0");
        }
    }

    /**
     * Backed by a unique constraint in migration V2. Checking here as well turns a raw
     * integrity violation into a meaningful 409, and catches case-only duplicates that a
     * case-sensitive database index would let through.
     *
     * @param excludeTeamId the team being renamed, so it does not collide with itself
     */
    private void requireUniqueTeamName(String name, Long excludeTeamId) {
        if (name == null || name.isBlank()) {
            return;
        }
        boolean duplicate = excludeTeamId == null
                ? teamRepository.existsByNameIgnoreCase(name)
                : teamRepository.existsByNameIgnoreCaseAndIdNot(name, excludeTeamId);
        if (duplicate) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A team named '" + name + "' already exists.");
        }
    }

    private MemberEntity requireMemberEntity(long memberId) {
        return memberRepository.findById(memberId)
                .orElseThrow(() -> NotFound.member(memberId));
    }

    /** A sprint inherits its team's access rules; it has no scope of its own. */
    private SprintEntity requireSprintEntity(long sprintId) {
        SprintEntity sprint = sprintRepository.findById(sprintId)
                .orElseThrow(() -> NotFound.sprint(sprintId));
        teamAccessService.requireAccess(sprint.getTeam().getId());
        return sprint;
    }

    private Member toMember(MemberEntity member) {
        return new Member(member.getId(), member.getTeam().getId(), member.getName(),
                member.getAllocationPercent(), member.getRole(), member.getSkills());
    }

    private Sprint toSprint(SprintEntity sprint) {
        return new Sprint(
                sprint.getId(),
                sprint.getTeam().getId(),
                sprint.getName(),
                sprint.getStartDate(),
                sprint.getEndDate(),
                sprint.getWorkingDays(),
                sprint.getHoursPerDay(),
                sprint.getFocusFactor(),
                sprint.getGoal(),
                sprint.getStatus() == null ? SprintStatus.PLANNING : sprint.getStatus(),
                sprint.getVersion()
        );
    }
}
