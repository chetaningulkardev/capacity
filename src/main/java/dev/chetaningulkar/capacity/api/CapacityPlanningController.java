package dev.chetaningulkar.capacity.api;

import dev.chetaningulkar.capacity.api.dto.CreateActivityRequest;
import dev.chetaningulkar.capacity.api.dto.CreateCeremonyRequest;
import dev.chetaningulkar.capacity.api.dto.CreateMemberRequest;
import dev.chetaningulkar.capacity.api.dto.CreateSprintRequest;
import dev.chetaningulkar.capacity.api.dto.CreateTeamRequest;
import dev.chetaningulkar.capacity.api.dto.LeaveTodayRow;
import dev.chetaningulkar.capacity.model.ActivityType;
import dev.chetaningulkar.capacity.model.Ceremony;
import dev.chetaningulkar.capacity.model.CommitmentHealth;
import dev.chetaningulkar.capacity.model.Member;
import dev.chetaningulkar.capacity.model.MemberActivity;
import dev.chetaningulkar.capacity.model.Sprint;
import dev.chetaningulkar.capacity.model.CapacityScenario;
import dev.chetaningulkar.capacity.model.CompletionForecast;
import dev.chetaningulkar.capacity.model.SkillCoverage;
import dev.chetaningulkar.capacity.model.TeamHealth;
import dev.chetaningulkar.capacity.model.ScenarioComparison;
import dev.chetaningulkar.capacity.model.SprintCapacity;
import dev.chetaningulkar.capacity.model.SprintStatus;
import dev.chetaningulkar.capacity.model.Team;
import dev.chetaningulkar.capacity.service.CapacityPlanningService;
import dev.chetaningulkar.capacity.service.ForecastService;
import dev.chetaningulkar.capacity.service.SkillCoverageService;
import dev.chetaningulkar.capacity.service.TeamHealthService;
import dev.chetaningulkar.capacity.service.CommitmentHealthService;
import dev.chetaningulkar.capacity.service.PlanningDataService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api")
public class CapacityPlanningController {

    private final PlanningDataService dataService;
    private final CapacityPlanningService capacityPlanningService;
    private final ForecastService forecastService;
    private final SkillCoverageService skillCoverageService;
    private final TeamHealthService teamHealthService;
    private final CommitmentHealthService commitmentHealthService;

    public CapacityPlanningController(PlanningDataService dataService,
                                      CapacityPlanningService capacityPlanningService,
                                      ForecastService forecastService,
                                      SkillCoverageService skillCoverageService,
                                      TeamHealthService teamHealthService,
                                      CommitmentHealthService commitmentHealthService) {
        this.dataService = dataService;
        this.capacityPlanningService = capacityPlanningService;
        this.forecastService = forecastService;
        this.skillCoverageService = skillCoverageService;
        this.teamHealthService = teamHealthService;
        this.commitmentHealthService = commitmentHealthService;
    }

    @PostMapping("/teams")
    @ResponseStatus(HttpStatus.CREATED)
    public Team createTeam(@Valid @RequestBody CreateTeamRequest request) {
        return dataService.saveTeam(request.name());
    }

    @GetMapping("/teams")
    public List<Team> listTeams() {
        return dataService.getTeams();
    }

    @PostMapping("/teams/{teamId}/members")
    @ResponseStatus(HttpStatus.CREATED)
    public Member createMember(@PathVariable long teamId, @Valid @RequestBody CreateMemberRequest request) {
        capacityPlanningService.requireTeam(teamId);
        return dataService.saveMember(teamId, request.name(), request.allocationPercent(),
                request.role(), request.skills());
    }

    @GetMapping("/teams/{teamId}/members")
    public List<Member> listMembers(@PathVariable long teamId) {
        capacityPlanningService.requireTeam(teamId);
        return dataService.getMembersByTeam(teamId);
    }

    @PostMapping("/teams/{teamId}/sprints")
    @ResponseStatus(HttpStatus.CREATED)
    public Sprint createSprint(@PathVariable long teamId, @Valid @RequestBody CreateSprintRequest request) {
        capacityPlanningService.requireTeam(teamId);
        double focus = request.focusFactor() == null
                ? CapacityPlanningService.DEFAULT_FOCUS_FACTOR
                : request.focusFactor();
        Sprint sprint = new Sprint(
                0,
                teamId,
                request.name(),
                request.startDate(),
                request.endDate(),
                request.workingDays(),
                request.hoursPerDay(),
                focus,
                request.goal(),
                request.status() == null ? SprintStatus.PLANNING : request.status()
        );
        return dataService.saveSprint(sprint);
    }

    @GetMapping("/teams/{teamId}/sprints")
    public List<Sprint> listSprints(@PathVariable long teamId) {
        capacityPlanningService.requireTeam(teamId);
        return dataService.getSprintsByTeam(teamId);
    }

    @PostMapping("/sprints/{sprintId}/leaves")
    public void addLeave(@PathVariable long sprintId, @Valid @RequestBody CreateActivityRequest request) {
        addActivity(sprintId, request, ActivityType.LEAVE);
    }

    @PostMapping("/sprints/{sprintId}/trainings")
    public void addTraining(@PathVariable long sprintId, @Valid @RequestBody CreateActivityRequest request) {
        addActivity(sprintId, request, ActivityType.TRAINING);
    }

    @PostMapping("/sprints/{sprintId}/ceremonies")
    @ResponseStatus(HttpStatus.CREATED)
    public Ceremony addCeremony(@PathVariable long sprintId, @Valid @RequestBody CreateCeremonyRequest request) {
        capacityPlanningService.requireSprint(sprintId);
        return dataService.addCeremony(sprintId, request.name(), request.hoursPerMember());
    }

    @GetMapping("/sprints/{sprintId}/capacity")
    public SprintCapacity getSprintCapacity(@PathVariable long sprintId) {
        return capacityPlanningService.calculateSprintCapacity(sprintId);
    }

    /** Story 7.4 — which skills this sprint is exposed on. */
    @GetMapping("/sprints/{sprintId}/skill-coverage")
    public List<SkillCoverage> skillCoverage(@PathVariable long sprintId) {
        return skillCoverageService.coverageFor(sprintId);
    }

    /** Story 7.8 — planning accuracy, spillover and churn, from closed sprints. */
    @GetMapping("/teams/{teamId}/health")
    public TeamHealth teamHealth(@PathVariable long teamId) {
        return teamHealthService.analyse(teamId);
    }

    /**
     * Story 7.3 — how many sprints the remaining work will take, with the odds attached.
     *
     * The backlog size is a parameter rather than derived from the stories, because the
     * question is usually asked about work that has not been entered yet: an epic being
     * scoped, or a proposal being sized in a planning meeting.
     */
    @GetMapping("/teams/{teamId}/forecast")
    public CompletionForecast forecast(@PathVariable long teamId,
                                       @RequestParam double backlogPoints) {
        return forecastService.forecast(teamId, backlogPoints);
    }

    /**
     * Story 7.2 — answers "what if?" without changing anything.
     *
     * A POST because the question travels in a body, not because it writes: nothing is
     * saved and running it twice changes nothing. That is worth stating, since a POST
     * normally implies otherwise.
     *
     * It is readable by a VIEWER for the same reason: asking a hypothetical question about
     * a plan is reading it, and a Scrum Master who cannot edit the sprint still needs to
     * be able to argue about it with evidence.
     */
    @PostMapping("/sprints/{sprintId}/capacity/scenario")
    public ScenarioComparison simulate(@PathVariable long sprintId,
                                       @RequestBody(required = false) CapacityScenario scenario) {
        return capacityPlanningService.compareScenario(sprintId,
                scenario == null ? new CapacityScenario(null, null, null, null) : scenario);
    }

    /**
     * Whether the sprint has committed to more than it can deliver.
     *
     * Derived from the sprint's own stories and its capacity, so the warning can never
     * disagree with the two figures it is drawn from.
     */
    @GetMapping("/sprints/{sprintId}/commitment-health")
    public CommitmentHealth getCommitmentHealth(@PathVariable long sprintId) {
        return commitmentHealthService.evaluate(sprintId);
    }

    @GetMapping("/sprints/{sprintId}/activities")
    public List<MemberActivity> listActivities(@PathVariable long sprintId) {
        capacityPlanningService.requireSprint(sprintId);
        return dataService.getActivitiesForSprint(sprintId);
    }

    @GetMapping("/reports/leaves")
    public List<LeaveTodayRow> listLeavesByDate(@RequestParam(required = false) LocalDate date) {
        LocalDate targetDate = date == null ? LocalDate.now() : date;
        return dataService.getLeaveRowsByDate(targetDate);
    }

    // ============= UPDATE OPERATIONS =============

    @PutMapping("/teams/{teamId}")
    public Team updateTeam(@PathVariable long teamId, @Valid @RequestBody CreateTeamRequest request) {
        return dataService.updateTeam(teamId, request.name());
    }

    @PutMapping("/members/{memberId}")
    public Member updateMember(@PathVariable long memberId, @Valid @RequestBody CreateMemberRequest request) {
        return dataService.updateMember(memberId, request.name(), request.allocationPercent(),
                request.role(), request.skills());
    }

    @PutMapping("/sprints/{sprintId}")
    public Sprint updateSprint(@PathVariable long sprintId, @Valid @RequestBody CreateSprintRequest request) {
        double focus = request.focusFactor() == null
                ? CapacityPlanningService.DEFAULT_FOCUS_FACTOR
                : request.focusFactor();
        return dataService.updateSprint(sprintId, request.name(), request.startDate(), request.endDate(),
                request.workingDays(), request.hoursPerDay(), focus, request.goal(), request.status(),
                request.version());
    }

    // ============= DELETE OPERATIONS =============

    @DeleteMapping("/teams/{teamId}")
    public void deleteTeam(@PathVariable long teamId) {
        dataService.deleteTeam(teamId);
    }

    @DeleteMapping("/members/{memberId}")
    public void deleteMember(@PathVariable long memberId) {
        dataService.deleteMember(memberId);
    }

    @DeleteMapping("/sprints/{sprintId}")
    public void deleteSprint(@PathVariable long sprintId) {
        dataService.deleteSprint(sprintId);
    }

    @DeleteMapping("/ceremonies/{ceremonyId}")
    public void deleteCeremony(@PathVariable long ceremonyId) {
        dataService.deleteCeremony(ceremonyId);
    }

    @DeleteMapping("/activities/{activityId}")
    public void deleteActivity(@PathVariable long activityId) {
        dataService.deleteActivity(activityId);
    }

    @GetMapping("/sprints/{sprintId}/ceremonies")
    public List<Ceremony> listCeremonies(@PathVariable long sprintId) {
        capacityPlanningService.requireSprint(sprintId);
        return dataService.getCeremoniesForSprint(sprintId);
    }

    private void addActivity(long sprintId, CreateActivityRequest request, ActivityType type) {
        dataService.addMemberActivity(request.memberId(), sprintId, type, request.hours(), request.date());
    }
}


