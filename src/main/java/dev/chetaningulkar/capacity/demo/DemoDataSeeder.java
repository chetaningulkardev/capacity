package dev.chetaningulkar.capacity.demo;

import dev.chetaningulkar.capacity.model.ActivityType;
import dev.chetaningulkar.capacity.model.Confidence;
import dev.chetaningulkar.capacity.model.DependencyStatus;
import dev.chetaningulkar.capacity.model.RiskLevel;
import dev.chetaningulkar.capacity.model.SprintStatus;
import dev.chetaningulkar.capacity.model.StoryStatus;
import dev.chetaningulkar.capacity.model.StoryType;
import dev.chetaningulkar.capacity.persistence.entity.BurndownPointEntity;
import dev.chetaningulkar.capacity.persistence.entity.CeremonyEntity;
import dev.chetaningulkar.capacity.persistence.entity.MemberActivityEntity;
import dev.chetaningulkar.capacity.persistence.entity.MemberEntity;
import dev.chetaningulkar.capacity.persistence.entity.PublicHolidayEntity;
import dev.chetaningulkar.capacity.persistence.entity.RetroActionEntity;
import dev.chetaningulkar.capacity.persistence.entity.RiskEntity;
import dev.chetaningulkar.capacity.persistence.entity.SprintCommitmentEntity;
import dev.chetaningulkar.capacity.persistence.entity.SprintDependencyEntity;
import dev.chetaningulkar.capacity.persistence.entity.SprintEntity;
import dev.chetaningulkar.capacity.persistence.entity.StoryEntity;
import dev.chetaningulkar.capacity.persistence.entity.TeamEntity;
import dev.chetaningulkar.capacity.service.WorkspaceService;
import dev.chetaningulkar.capacity.persistence.repository.BurndownPointRepository;
import dev.chetaningulkar.capacity.persistence.repository.CeremonyRepository;
import dev.chetaningulkar.capacity.persistence.repository.MemberActivityRepository;
import dev.chetaningulkar.capacity.persistence.repository.MemberRepository;
import dev.chetaningulkar.capacity.persistence.repository.PublicHolidayRepository;
import dev.chetaningulkar.capacity.persistence.repository.RetroActionRepository;
import dev.chetaningulkar.capacity.persistence.repository.RiskRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintCommitmentRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintDependencyRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintRepository;
import dev.chetaningulkar.capacity.persistence.repository.StoryRepository;
import dev.chetaningulkar.capacity.persistence.repository.TeamRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.List;

/**
 * Seeds a realistic demo dataset so every feature — capacity, velocity, burndown,
 * utilisation, risks, retros, holidays and CSV export — has something truthful to render
 * on a fresh checkout.
 *
 * The scenario is a digital product delivered by two squads, with six closed sprints
 * of history, one active sprint per squad and one planned sprint. Sprint windows are
 * anchored to the current week, so date-sensitive screens (leave today, burndown, sprint
 * calendar) are populated on a fresh database.
 *
 * Guardrails: dev profile only, switched off by {@code app.demo-data.enabled=false}; seeded
 * showcase records are inserted only when their feature has no existing records.
 */
@Component
@Profile("dev")
@ConditionalOnProperty(prefix = "app.demo-data", name = "enabled", havingValue = "true", matchIfMissing = true)
public class DemoDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoDataSeeder.class);

    private static final String PRODUCT_DELIVERY = "Customer Experience";
    private static final String PLATFORM_ENGINEERING = "Cloud Platform";

    /**
     * Presence of the in-flight sprint is what marks a squad as already seeded. Checking a
     * sprint rather than the team means a team someone created by hand with the same name
     * is adopted and filled in, instead of colliding with the unique team-name constraint.
     */
    private static final String PRODUCT_DELIVERY_MARKER_SPRINT = "Sprint 25 — Release Readiness";
    private static final String PLATFORM_ENGINEERING_MARKER_SPRINT = "Platform 16 — Service Reliability";
    private static final String COMPLETED_SPRINT_FOR_BURNDOWN = "Sprint 24 — Workspace Governance";

    private static final double HOURS_PER_DAY = 8.0;
    private static final int WORKING_DAYS = 10;

    private final TeamRepository teamRepository;
    private final WorkspaceService workspaceService;
    private final MemberRepository memberRepository;
    private final SprintRepository sprintRepository;
    private final MemberActivityRepository memberActivityRepository;
    private final CeremonyRepository ceremonyRepository;
    private final RiskRepository riskRepository;
    private final RetroActionRepository retroActionRepository;
    private final PublicHolidayRepository publicHolidayRepository;
    private final StoryRepository storyRepository;
    private final BurndownPointRepository burndownPointRepository;
    private final SprintCommitmentRepository sprintCommitmentRepository;
    private final SprintDependencyRepository sprintDependencyRepository;

    public DemoDataSeeder(TeamRepository teamRepository,
            MemberRepository memberRepository,
            SprintRepository sprintRepository,
            MemberActivityRepository memberActivityRepository,
            CeremonyRepository ceremonyRepository,
            RiskRepository riskRepository,
            RetroActionRepository retroActionRepository,
            PublicHolidayRepository publicHolidayRepository,
            StoryRepository storyRepository,
            BurndownPointRepository burndownPointRepository,
            SprintCommitmentRepository sprintCommitmentRepository,
            SprintDependencyRepository sprintDependencyRepository,
            WorkspaceService workspaceService) {
        this.workspaceService = workspaceService;
        this.teamRepository = teamRepository;
        this.memberRepository = memberRepository;
        this.sprintRepository = sprintRepository;
        this.memberActivityRepository = memberActivityRepository;
        this.ceremonyRepository = ceremonyRepository;
        this.riskRepository = riskRepository;
        this.retroActionRepository = retroActionRepository;
        this.publicHolidayRepository = publicHolidayRepository;
        this.storyRepository = storyRepository;
        this.burndownPointRepository = burndownPointRepository;
        this.sprintCommitmentRepository = sprintCommitmentRepository;
        this.sprintDependencyRepository = sprintDependencyRepository;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        LocalDate currentSprintStart = LocalDate.now().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));

        seedProductDelivery(currentSprintStart);
        seedPlatformEngineering(currentSprintStart);
        seedShowcaseRecords();

        log.info("Demo data ready: {} teams, {} members, {} sprints, {} stories.",
                teamRepository.count(), memberRepository.count(),
                sprintRepository.count(), storyRepository.count());
    }

    // ------------------------------------------------------------------
    // Squad 1 — product delivery
    // ------------------------------------------------------------------

    private void seedProductDelivery(LocalDate currentSprintStart) {
        TeamEntity team = team(PRODUCT_DELIVERY);
        if (alreadySeeded(team, PRODUCT_DELIVERY_MARKER_SPRINT)) {
            log.debug("Demo data for '{}' already present — seeding skipped.", PRODUCT_DELIVERY);
            return;
        }

        MemberEntity aarav = member(team, "Alex Morgan", 1.0, "Tech Lead", "Java, Kafka, System Design");
        MemberEntity anika = member(team, "Jordan Taylor", 1.0, "Developer", "Java, React, GraphQL");
        MemberEntity rohan = member(team, "Casey Reed", 0.8, "Developer", "Java, React");
        // A deliberately uneven skill distribution gives the coverage view a real gap to show.
        MemberEntity karan = member(team, "Morgan Blake", 0.6, "SRE", "Terraform, Kubernetes, Java");
        MemberEntity neha = member(team, "Avery Parker", 0.5, "Developer", "Accessibility, Product Design");
        MemberEntity priya = member(team, "Sam Rivera", 1.0, "QA", "Playwright, React");
        List<MemberEntity> squad = List.of(aarav, anika, rohan, karan, neha, priya);

        // Sprint 21 — closed. The squad's first full sprint on the planning platform.
        SprintEntity s21 = sprint(team, "Sprint 21 — Customer Dashboard", currentSprintStart.minusWeeks(8), 0.80);
        ceremonies(s21);
        stories(s21, squad, List.of(
                story("Show delivery milestones on the workspace overview", StoryType.STORY, 8, 4, StoryStatus.DONE,
                        "Given an active workstream, then its next milestone and owner appear on the overview."),
                story("Resume a saved planning workspace", StoryType.STORY, 5, 3, StoryStatus.DONE,
                        "Given a returning planner, then the last selected workspace is restored."),
                story("Save work-in-progress during a planning session", StoryType.STORY, 5, 3, StoryStatus.DONE,
                        "Given an active session, then changes are persisted without losing the latest update."),
                story("Draft work is lost after an unexpected restart", StoryType.BUG, 3, 2, StoryStatus.DONE,
                        "Given an unexpected restart, then the most recent saved draft is available."),
                story("Spike: evaluate audit-history retention options", StoryType.SPIKE, 2, 2, StoryStatus.DONE,
                        "A written recommendation compares retention, cost and query performance."),
                story("Archive a completed workstream from the overview", StoryType.STORY, 3, 2, StoryStatus.TODO,
                        "Given an archived workstream, then it no longer appears in active planning.")));
        activities(s21, List.of(
                leave(aarav, 2, 8), leave(neha, 6, 8), training(anika, 4, 4)));
        risks(s21, List.of(
                risk("Watch-history service owned by another team is not yet load tested",
                        RiskLevel.HIGH, RiskLevel.MEDIUM, "Joint load test booked for week 2."),
                risk("Device lab has no 2018-era smart TVs", RiskLevel.MEDIUM, RiskLevel.MEDIUM,
                        "Two units ordered; emulator used until they arrive.")));
        retros(s21, List.of(
                retro("Pair on application internals before estimating", "PROCESS", "Casey Reed", true),
                retro("Add a dashboard for checkpoint write latency", "TOOLING", "Alex Morgan", true),
                retro("Stop pulling stories in on the last two days", "PROCESS", "Jordan Taylor", false)));

        // Sprint 22 — closed. Workspace and notification preferences.
        SprintEntity s22 = sprint(team, "Sprint 22 — Account Preferences", currentSprintStart.minusWeeks(6), 0.80);
        ceremonies(s22);
        stories(s22, squad, List.of(
                story("Configure workspace notification preferences", StoryType.STORY, 8, 5, StoryStatus.DONE,
                        "Given updated preferences, then notifications follow the selected channels and schedule."),
                story("Respect data-retention settings for exported reports", StoryType.STORY, 5, 3, StoryStatus.DONE,
                        "Given a retention policy, then expired exports are no longer available."),
                story("Record planning changes in the audit history", StoryType.STORY, 5, 3, StoryStatus.DONE,
                        "Given a planning update, then its actor, time and change are recorded."),
                story("Workspace preferences reset after an account update", StoryType.BUG, 5, 4, StoryStatus.DONE,
                        "Given an account update, then workspace preferences remain unchanged."),
                story("Retire the legacy workspace-settings selector", StoryType.TECH_DEBT, 3, 2, StoryStatus.DONE,
                        "Given the replacement is live, then the legacy selector is removed."),
                story("Add configurable accessibility preferences", StoryType.STORY, 8, 4, StoryStatus.IN_PROGRESS,
                        "Given a saved preference, then the interface applies it on the next visit.")));
        activities(s22, List.of(
                leave(karan, 1, 8), leave(karan, 2, 8), leave(priya, 9, 4), training(neha, 3, 6)));
        risks(s22, List.of(
                risk("API contract renegotiation may change egress cost mid-quarter",
                        RiskLevel.MEDIUM, RiskLevel.LOW, "Tracked by finance; no engineering action yet."),
                risk("Retention policy needs governance approval", RiskLevel.HIGH, RiskLevel.HIGH,
                        "Review with the data-governance owner before the next sprint.")));
        retros(s22, List.of(
                retro("Telemetry dashboards paid off — keep investing", "TOOLING", "Alex Morgan", true),
                retro("Split 8-point stories at refinement", "PROCESS", "Sam Rivera", true)));

        // Sprint 23 — closed. Reporting and data-export improvements.
        SprintEntity s23 = sprint(team, "Sprint 23 — Notification Settings", currentSprintStart.minusWeeks(4), 0.85);
        ceremonies(s23);
        stories(s23, squad, List.of(
                story("Export a sprint plan for offline review", StoryType.STORY, 8, 4, StoryStatus.DONE,
                        "Given an authorized planner, then the current sprint plan can be exported for review."),
                story("Enforce workspace-level export limits", StoryType.STORY, 5, 3, StoryStatus.DONE,
                        "Given the workspace limit is reached, then another export is refused with a clear message."),
                story("Expire shared report links after 48 hours", StoryType.STORY, 5, 4, StoryStatus.DONE,
                        "Given the expiry time has passed, then the shared report is no longer available."),
                story("Resume an interrupted report export", StoryType.STORY, 3, 3, StoryStatus.DONE,
                        "Given a transient failure, then the export can resume without duplicating the report."),
                story("A retried export creates duplicate audit entries", StoryType.BUG, 3, 2, StoryStatus.DONE,
                        "Given a retried export, then the action is recorded once."),
                story("Schedule recurring capacity reports", StoryType.STORY, 8, 5, StoryStatus.TODO,
                        "Given a saved schedule, then the report is generated at the configured interval.")));
        activities(s23, List.of(
                leave(anika, 3, 8), leave(anika, 4, 8), leave(rohan, 8, 8), training(priya, 1, 8)));
        risks(s23, List.of(
                risk("External reporting service has no isolated test environment", RiskLevel.HIGH, RiskLevel.MEDIUM,
                        "Request a sandbox and use contract tests until it is available.")));
        retros(s23, List.of(
                retro("The holiday in week 1 was not planned for — check the calendar at planning",
                        "PLANNING", "Casey Reed", true),
                retro("Contract tests caught two integration regressions — extend coverage",
                        "QUALITY", "Morgan Blake", false)));

        // Sprint 24 — closed. Workspace roles and access controls.
        SprintEntity s24 = sprint(team, "Sprint 24 — Workspace Governance",
                currentSprintStart.minusWeeks(2), 0.85);
        ceremonies(s24);
        stories(s24, squad, List.of(
                story("Create role profiles for project workspaces", StoryType.STORY, 5, 3, StoryStatus.DONE,
                        "Given a workspace, then an administrator can create and assign a role profile."),
                story("Viewer role hides restricted planning data", StoryType.STORY, 8, 4, StoryStatus.DONE,
                        "Given a viewer role, then restricted planning data is not displayed."),
                story("Require additional verification for workspace administrators", StoryType.STORY, 5, 3,
                        StoryStatus.DONE, "Given an administrator action, then the required verification is enforced."),
                story("Keep notification preferences separate by workspace", StoryType.STORY, 8, 5,
                        StoryStatus.DONE, "Given two workspaces, then each retains its own notification settings."),
                story("Viewer role exposed restricted planning data", StoryType.BUG, 5, 4, StoryStatus.DONE,
                        "Given a viewer role, then restricted data is absent from both views and exports."),
                story("Migrate workspace settings from the legacy schema", StoryType.TECH_DEBT, 5, 3,
                        StoryStatus.IN_PROGRESS, "Given the migration is complete, then legacy columns are removed.")));
        activities(s24, List.of(
                leave(aarav, 9, 8), leave(neha, 1, 4), training(rohan, 5, 8), training(karan, 5, 8)));
        risks(s24, List.of(
                risk("Role mappings are inconsistent across workspaces", RiskLevel.HIGH, RiskLevel.HIGH,
                        "Apply the most restrictive mapping until workspace roles are reconciled."),
                risk("Administrator recovery flow needs a security review", RiskLevel.MEDIUM, RiskLevel.MEDIUM,
                        "Review booked for the first week of the next sprint.")));
        retros(s24, List.of(
                retro("Two people on one epic worked well — repeat it", "PROCESS", "Jordan Taylor", true),
                retro("Agree workspace access-data ownership with the platform team", "DEPENDENCY", "Alex Morgan", false)));

        // Sprint 25 — in flight. Today always falls inside this window.
        SprintEntity s25 = sprint(team, "Sprint 25 — Release Readiness", currentSprintStart, 0.85);
        ceremonies(s25);
        stories(s25, squad, List.of(
                story("Show release readiness across active workstreams", StoryType.STORY, 13, 5,
                        StoryStatus.IN_PROGRESS,
                        "Given a programme, then each workstream's readiness and open risks are visible."),
                story("Summarize milestone status by workstream", StoryType.STORY, 5, 3, StoryStatus.DONE,
                        "Given a programme, then milestone status is current and filterable by workstream."),
                story("Notify owners before a critical delivery milestone", StoryType.STORY, 3, 2, StoryStatus.DONE,
                        "Given an approaching milestone, then its owner receives a timely reminder."),
                story("Use the last reliable status when a workstream feed is unavailable", StoryType.STORY, 8, 5,
                        StoryStatus.IN_PROGRESS, "Given a feed outage, then users see the last update and its timestamp."),
                story("Readiness report shows stale dates after a reschedule", StoryType.BUG, 3, 3, StoryStatus.TODO,
                        "Given a rescheduled milestone, then the report reflects its current date."),
                story("Spike: estimate peak demand for quarterly planning", StoryType.SPIKE, 3, 3, StoryStatus.TODO,
                        "A written capacity plan states the assumptions and tested demand range."),
                story("Notify dependent teams when a milestone is blocked", StoryType.STORY, 5, 4, StoryStatus.TODO,
                        "Given a blocked milestone, then dependent teams receive an actionable update.")));
        activities(s25, List.of(
                leave(neha, todayIndex(currentSprintStart), 8),
                leave(karan, 8, 8),
                training(aarav, 3, 4),
                training(priya, 3, 4)));
        risks(s25, List.of(
                risk("Programme status feed has not been tested at peak reporting volume",
                        RiskLevel.HIGH, RiskLevel.HIGH, "A load test is scheduled before rollout; cached status is the fallback."),
                risk("Workspace migration knowledge is held by one part-time specialist",
                        RiskLevel.HIGH, RiskLevel.MEDIUM, "Schedule pairing and document the migration runbook."),
                risk("Quarterly reporting competes with the nightly data import",
                        RiskLevel.LOW, RiskLevel.MEDIUM, "Move the scheduled refresh outside the import window.")));
        retros(s25, List.of(
                retro("Carry the release-readiness runbook into the next sprint", "PROCESS", "Casey Reed", false)));

        // Sprint 26 — planned. Nothing started yet.
        SprintEntity s26 = sprint(team, "Sprint 26 — Search & Discovery", currentSprintStart.plusWeeks(2), 0.85);
        ceremonies(s26);
        stories(s26, squad, List.of(
                story("Search planning work by title and owner", StoryType.STORY, 8, 4, StoryStatus.TODO,
                        "Given a title or owner, then matching work items appear in the first results."),
                story("Filter work items by team and delivery date", StoryType.STORY, 5, 3, StoryStatus.TODO,
                        "Given a team and date range, then matching work items are returned."),
                story("Suggest related work from shared dependencies", StoryType.STORY, 8, 4, StoryStatus.TODO,
                        "Given a selected work item, then related dependencies are available for review."),
                story("Retire the legacy planning search index", StoryType.TECH_DEBT, 5, 3, StoryStatus.TODO,
                        "Given the replacement index serves all queries, then the legacy index is removed."),
                story("Spike: search relevance for planning terminology", StoryType.SPIKE, 3, 3, StoryStatus.TODO,
                        "A written recommendation defines relevance measures and sample queries.")));
        risks(s26, List.of(
                risk("Search relevance has no agreed success metric yet", RiskLevel.MEDIUM, RiskLevel.HIGH,
                        "Analytics to define the metric before planning.")));

        // Two holidays land on working days inside seeded sprints and genuinely reduce
        // capacity; one deliberately falls on a Saturday to prove it is ignored.
        holiday(team, currentSprintStart.minusWeeks(4).plusDays(2), "Regional Service Day");
        holiday(team, currentSprintStart.minusWeeks(2).plusDays(3), "Regional Public Holiday");
        holiday(team, currentSprintStart.plusDays(9), "Team Recharge Day");
        holiday(team, currentSprintStart.plusDays(5), "Weekend Event Day (no capacity impact)");
    }

    // ------------------------------------------------------------------
    // Squad 2 — platform engineering
    // ------------------------------------------------------------------

    private void seedPlatformEngineering(LocalDate currentSprintStart) {
        TeamEntity team = team(PLATFORM_ENGINEERING);
        if (alreadySeeded(team, PLATFORM_ENGINEERING_MARKER_SPRINT)) {
            log.debug("Demo data for '{}' already present — seeding skipped.", PLATFORM_ENGINEERING);
            return;
        }

        MemberEntity arjun = member(team, "Riley Quinn", 1.0, "Tech Lead", "Go, Kafka, Postgres");
        MemberEntity meera = member(team, "Taylor Brooks", 1.0, "Developer", "Go, Postgres");
        MemberEntity dev = member(team, "Jamie Carter", 0.75, "SRE", "Kubernetes, Go, Observability");
        MemberEntity nisha = member(team, "Drew Ellis", 0.5, "Developer", "Go");
        MemberEntity kabir = member(team, "Cameron Dale", 0.9, "QA", "Playwright, Go");
        List<MemberEntity> squad = List.of(arjun, meera, dev, nisha, kabir);

        SprintEntity p14 = sprint(team, "Platform 14 — Event Processing", currentSprintStart.minusWeeks(4), 0.75);
        ceremonies(p14);
        stories(p14, squad, List.of(
                story("Process a scheduled batch within its delivery window", StoryType.STORY, 13, 5, StoryStatus.DONE,
                        "Given a scheduled batch, then processing completes within the agreed window."),
                story("Attribute cloud usage to a workspace", StoryType.STORY, 5, 3, StoryStatus.DONE,
                        "Given a completed job, then its compute cost is attributed to the owning workspace."),
                story("Retry a failed job without replaying completed work", StoryType.STORY, 5, 4, StoryStatus.DONE,
                        "Given one failed job, then only the failed step is retried."),
                story("Worker retains temporary files after failure", StoryType.BUG, 3, 2, StoryStatus.DONE,
                        "Given a failed job, then no temporary files remain after cleanup.")));
        activities(p14, List.of(leave(nisha, 2, 4), training(dev, 4, 8)));
        risks(p14, List.of(
                risk("Worker capacity is shared with the analytics team", RiskLevel.MEDIUM, RiskLevel.HIGH,
                        "Reserved capacity agreed for release weeks.")));
        retros(p14, List.of(retro("Cost reporting should have been sprint one", "PLANNING", "Taylor Brooks", true)));

        SprintEntity p15 = sprint(team, "Platform 15 — API & Integration Readiness", currentSprintStart.minusWeeks(2), 0.75);
        ceremonies(p15);
        stories(p15, squad, List.of(
                story("Route service requests to the lowest-latency region", StoryType.STORY, 8, 5, StoryStatus.DONE,
                        "Given a request location, then routing meets the agreed response-time objective."),
                story("Pre-warm shared reference data before a release", StoryType.STORY, 8, 4, StoryStatus.DONE,
                        "Given a release window, then reference data is available before launch."),
                story("Remove archived records from the regional cache", StoryType.STORY, 5, 3,
                        StoryStatus.DONE, "Given an archived record, then no region returns it after refresh."),
                story("Request retries overload the service after a timeout", StoryType.BUG, 5, 4, StoryStatus.IN_PROGRESS,
                        "Given a timeout, then retries stay within the agreed request ceiling."),
                story("Replace the custom integration health checker", StoryType.TECH_DEBT, 3, 2, StoryStatus.DONE,
                        "Given managed health checks are active, then the custom checker is removed.")));
        activities(p15, List.of(leave(kabir, 1, 8), leave(arjun, 8, 8), training(meera, 2, 4)));
        risks(p15, List.of(
                risk("Single external provider supports the release integration", RiskLevel.HIGH, RiskLevel.MEDIUM,
                        "Evaluate an alternative provider and document the manual failover runbook.")));
        retros(p15, List.of(
                retro("The release runbook needs a dry run, not just a document", "PROCESS", "Riley Quinn", true),
                retro("Add edge latency to the team dashboard", "TOOLING", "Jamie Carter", false)));

        SprintEntity p16 = sprint(team, "Platform 16 — Service Reliability", currentSprintStart, 0.75);
        ceremonies(p16);
        stories(p16, squad, List.of(
                story("One service health view per region", StoryType.STORY, 8, 4,
                        StoryStatus.IN_PROGRESS,
                        "Given a region, then availability, error rate and latency appear on one page."),
                story("Alert when the error rate exceeds its threshold", StoryType.STORY, 5, 3,
                        StoryStatus.DONE, "Given a sustained breach, then the on-call engineer is paged once."),
                story("Attribute cloud usage to teams and environments", StoryType.STORY, 8, 5, StoryStatus.TODO,
                        "Given a billing period, then the agreed share of cloud usage is attributed."),
                story("Trace a service request end to end", StoryType.STORY, 5, 4, StoryStatus.TODO,
                        "Given a request id, then every service hop appears in one trace."),
                story("Spike: sampling strategy for service traces", StoryType.SPIKE, 2, 2, StoryStatus.DONE,
                        "A written recommendation with a cost estimate.")));
        activities(p16, List.of(
                leave(dev, todayIndex(currentSprintStart), 4),
                leave(meera, 9, 8),
                training(nisha, 2, 4)));
        risks(p16, List.of(
                risk("Trace volume could double the observability bill", RiskLevel.MEDIUM, RiskLevel.HIGH,
                        "Sampling spike lands before rollout."),
                risk("The on-call rota has only three people", RiskLevel.HIGH, RiskLevel.MEDIUM,
                        "Two engineers being onboarded next sprint.")));

        holiday(team, currentSprintStart.minusWeeks(2).plusDays(3), "Regional Public Holiday");
        holiday(team, currentSprintStart.plusDays(9), "Team Recharge Day");
    }

    /**
     * Gives the remaining report and coordination pages representative records while
     * leaving external integrations unconfigured. The checks make this additive for an
     * existing development database and prevent duplicate sample rows on restart.
     */
    private void seedShowcaseRecords() {
        TeamEntity productDelivery = teamRepository.findByNameIgnoreCase(PRODUCT_DELIVERY).orElse(null);
        TeamEntity platformEngineering = teamRepository.findByNameIgnoreCase(PLATFORM_ENGINEERING).orElse(null);
        if (productDelivery == null || platformEngineering == null) {
            return;
        }

        List<SprintEntity> productSprints = sprintRepository.findByTeamIdOrderByIdAsc(productDelivery.getId());
        SprintEntity activeSprint = productSprints.stream()
                .filter(sprint -> PRODUCT_DELIVERY_MARKER_SPRINT.equals(sprint.getName()))
                .findFirst().orElse(null);
        SprintEntity completedSprint = productSprints.stream()
                .filter(sprint -> COMPLETED_SPRINT_FOR_BURNDOWN.equals(sprint.getName()))
                .findFirst().orElse(null);

        if (activeSprint != null && sprintCommitmentRepository
                .findBySprintIdOrderByPositionAscIdAsc(activeSprint.getId()).isEmpty()) {
            seedCommitment(activeSprint);
        }
        if (completedSprint != null
                && burndownPointRepository.findBySprintIdOrderByPointDateAsc(completedSprint.getId()).isEmpty()) {
            seedBurndown(completedSprint);
        }
        if (sprintDependencyRepository.findForTeam(productDelivery.getId()).isEmpty()) {
            seedDependency(productDelivery, platformEngineering, activeSprint);
        }
    }

    private void seedCommitment(SprintEntity sprint) {
        double committedPoints = storyRepository.findBySprintIdOrderByIdAsc(sprint.getId()).stream()
                .mapToDouble(StoryEntity::getStoryPoints)
                .sum();

        SprintCommitmentEntity commitment = new SprintCommitmentEntity();
        commitment.setSprint(sprint);
        commitment.setTeamName(PRODUCT_DELIVERY);
        commitment.setScope("Deliver release readiness, milestone visibility and reliability improvements.");
        commitment.setCommittedPoints(committedPoints);
        commitment.setConfidence(Confidence.MEDIUM);
        commitment.setRemarksJira("In progress");
        commitment.setCapacityHours(226.0);
        commitment.setOverspill("5 points carried forward from the previous sprint.");
        commitment.setTodoSupport("Cloud Platform to provide the service health endpoint.");
        commitment.setPosition(0);
        sprintCommitmentRepository.save(commitment);
    }

    private void seedBurndown(SprintEntity sprint) {
        List<StoryEntity> stories = storyRepository.findBySprintIdOrderByIdAsc(sprint.getId());
        double initialPoints = stories.stream().mapToDouble(StoryEntity::getStoryPoints).sum();
        double remainingPoints = stories.stream()
                .filter(story -> story.getStatus() != StoryStatus.DONE)
                .mapToDouble(StoryEntity::getStoryPoints)
                .sum();

        for (int day = 0; day < WORKING_DAYS; day++) {
            double progress = day / (double) (WORKING_DAYS - 1);
            BurndownPointEntity point = new BurndownPointEntity();
            point.setSprint(sprint);
            point.setPointDate(workingDay(sprint.getStartDate(), day));
            point.setRemainingPoints(remainingPoints + (initialPoints - remainingPoints) * (1.0 - progress));
            burndownPointRepository.save(point);
        }
    }

    private void seedDependency(TeamEntity blockedTeam, TeamEntity blockingTeam, SprintEntity sprint) {
        SprintDependencyEntity dependency = new SprintDependencyEntity();
        dependency.setBlockedTeam(blockedTeam);
        dependency.setBlockingTeam(blockingTeam);
        dependency.setSprint(sprint);
        dependency.setDescription("Service health endpoint required for the regional operations view.");
        dependency.setNeededBy(sprint == null ? null : workingDay(sprint.getStartDate(), 8));
        dependency.setStatus(DependencyStatus.OPEN);
        sprintDependencyRepository.save(dependency);
    }

    // ------------------------------------------------------------------
    // building blocks
    // ------------------------------------------------------------------

    private TeamEntity team(String name) {
        return teamRepository.findByNameIgnoreCase(name).orElseGet(() -> {
            TeamEntity team = new TeamEntity();
            team.setName(name);
            // The seeder writes through the repository rather than the service, so it has
            // to supply what the service would. It runs before anybody has signed in, so
            // this resolves to the default workspace V11 created.
            team.setWorkspace(workspaceService.currentWorkspace());
            return teamRepository.save(team);
        });
    }

    private boolean alreadySeeded(TeamEntity team, String markerSprintName) {
        return sprintRepository.findByTeamIdOrderByIdAsc(team.getId()).stream()
                .anyMatch(sprint -> markerSprintName.equals(sprint.getName()));
    }

    private MemberEntity member(TeamEntity team, String name, double allocation) {
        return member(team, name, allocation, null, null);
    }

    /**
     * A member with a profile.
     *
     * The demo squads carry roles and skills because several features are only visible
     * when they are populated — skill coverage in particular reads as broken against a
     * team whose skills are all null, when in fact there is simply nothing to report.
     * The distributions are deliberately uneven so the skill-coverage view has a real
     * single-person dependency to identify.
     */
    private MemberEntity member(TeamEntity team, String name, double allocation,
                                String role, String skills) {
        MemberEntity member = new MemberEntity();
        member.setTeam(team);
        member.setName(name);
        member.setAllocationPercent(allocation);
        member.setRole(role);
        member.setSkills(skills);
        return memberRepository.save(member);
    }

    /** A two-week sprint: Monday to the Friday of the following week, ten working days. */
    private SprintEntity sprint(TeamEntity team, String name, LocalDate start, double focusFactor) {
        SprintEntity sprint = new SprintEntity();
        sprint.setTeam(team);
        sprint.setName(name);
        sprint.setStartDate(start);
        sprint.setEndDate(start.plusDays(11));
        sprint.setWorkingDays(WORKING_DAYS);
        sprint.setHoursPerDay(HOURS_PER_DAY);
        sprint.setFocusFactor(focusFactor);
        String sprintFocus = name.substring(name.indexOf('—') + 1).trim();
        sprint.setGoal("Deliver the " + sprintFocus + " outcomes with quality and operational readiness.");
        // Derived from the dates rather than set by each caller. This file described four
        // sprints as "closed" in its comments while leaving every one of them in PLANNING,
        // so the demo advertised history it did not have: the completion forecast and the
        // team-health view both correctly refused to report on it, and looked broken.
        sprint.setStatus(statusFor(start));
        return sprintRepository.save(sprint);
    }

    /** A sprint that finished before today is closed; the one containing today is active. */
    private SprintStatus statusFor(LocalDate start) {
        LocalDate today = LocalDate.now();
        if (start.plusDays(11).isBefore(today)) {
            return SprintStatus.CLOSED;
        }
        return start.isAfter(today) ? SprintStatus.PLANNING : SprintStatus.ACTIVE;
    }

    private void ceremonies(SprintEntity sprint) {
        ceremony(sprint, "Daily stand-up", 2.5);
        ceremony(sprint, "Sprint planning", 3.0);
        ceremony(sprint, "Backlog refinement", 2.0);
        ceremony(sprint, "Sprint review", 1.5);
        ceremony(sprint, "Retrospective", 1.5);
    }

    private void ceremony(SprintEntity sprint, String name, double hoursPerMember) {
        CeremonyEntity ceremony = new CeremonyEntity();
        ceremony.setSprint(sprint);
        ceremony.setName(name);
        ceremony.setHoursPerMember(hoursPerMember);
        ceremonyRepository.save(ceremony);
    }

    /** Stories are dealt round-robin across the squad so utilisation is never one-sided. */
    private void stories(SprintEntity sprint, List<MemberEntity> squad, List<StorySeed> seeds) {
        for (int index = 0; index < seeds.size(); index++) {
            StorySeed seed = seeds.get(index);
            StoryEntity story = new StoryEntity();
            story.setSprint(sprint);
            // Every fourth story is left unassigned: a backlog is never fully allocated at
            // planning, and the UI needs that case represented.
            story.setMember(index % 4 == 3 ? null : squad.get(index % squad.size()));
            story.setTitle(seed.title());
            story.setType(seed.type());
            story.setStoryPoints(seed.points());
            story.setComplexity(seed.complexity());
            story.setStatus(seed.status());
            story.setAcceptance(seed.acceptance());
            storyRepository.save(story);
        }
    }

    private void activities(SprintEntity sprint, List<ActivitySeed> seeds) {
        for (ActivitySeed seed : seeds) {
            MemberActivityEntity activity = new MemberActivityEntity();
            activity.setSprint(sprint);
            activity.setMember(seed.member());
            activity.setType(seed.type());
            activity.setHours(seed.hours());
            activity.setActivityDate(workingDay(sprint.getStartDate(), seed.dayOffset()));
            memberActivityRepository.save(activity);
        }
    }

    private void risks(SprintEntity sprint, List<RiskSeed> seeds) {
        for (RiskSeed seed : seeds) {
            RiskEntity risk = new RiskEntity();
            risk.setSprint(sprint);
            risk.setDescription(seed.description());
            risk.setImpact(seed.impact());
            risk.setProbability(seed.probability());
            risk.setMitigation(seed.mitigation());
            riskRepository.save(risk);
        }
    }

    private void retros(SprintEntity sprint, List<RetroSeed> seeds) {
        for (RetroSeed seed : seeds) {
            RetroActionEntity action = new RetroActionEntity();
            action.setSprint(sprint);
            action.setItem(seed.item());
            action.setCategory(seed.category());
            action.setOwner(seed.owner());
            action.setDone(seed.done());
            retroActionRepository.save(action);
        }
    }

    private void holiday(TeamEntity team, LocalDate date, String name) {
        if (publicHolidayRepository.existsByTeamIdAndDate(team.getId(), date)) {
            return;
        }
        PublicHolidayEntity holiday = new PublicHolidayEntity();
        holiday.setTeam(team);
        holiday.setDate(date);
        holiday.setName(name);
        publicHolidayRepository.save(holiday);
    }

    /**
     * Maps a zero-based working-day index onto a real weekday, so seeded leave never lands
     * on a Saturday — a date the API itself rejects.
     */
    private static LocalDate workingDay(LocalDate sprintStart, int workingDayIndex) {
        int clamped = Math.max(0, Math.min(WORKING_DAYS - 1, workingDayIndex));
        return sprintStart.plusDays(clamped + (clamped / 5) * 2L);
    }

    /**
     * The working-day index of today inside the in-flight sprint, so the "leave today"
     * report is populated whenever the application is started on a weekday.
     */
    private static int todayIndex(LocalDate currentSprintStart) {
        LocalDate today = LocalDate.now();
        if (today.getDayOfWeek().getValue() > 5) {
            // Seeded at a weekend: fall back to the Friday of week one.
            return 4;
        }
        long calendarDays = ChronoUnit.DAYS.between(currentSprintStart, today);
        return (int) (calendarDays - (calendarDays / 7) * 2);
    }

    private static StorySeed story(String title, StoryType type, double points, int complexity,
                                   StoryStatus status, String acceptance) {
        return new StorySeed(title, type, points, complexity, status, acceptance);
    }

    private static ActivitySeed leave(MemberEntity member, int dayOffset, double hours) {
        return new ActivitySeed(member, ActivityType.LEAVE, dayOffset, hours);
    }

    private static ActivitySeed training(MemberEntity member, int dayOffset, double hours) {
        return new ActivitySeed(member, ActivityType.TRAINING, dayOffset, hours);
    }

    private static RiskSeed risk(String description, RiskLevel impact, RiskLevel probability, String mitigation) {
        return new RiskSeed(description, impact, probability, mitigation);
    }

    private static RetroSeed retro(String item, String category, String owner, boolean done) {
        return new RetroSeed(item, category, owner, done);
    }

    private record StorySeed(String title, StoryType type, double points, int complexity,
                             StoryStatus status, String acceptance) {
    }

    private record ActivitySeed(MemberEntity member, ActivityType type, int dayOffset, double hours) {
    }

    private record RiskSeed(String description, RiskLevel impact, RiskLevel probability, String mitigation) {
    }

    private record RetroSeed(String item, String category, String owner, boolean done) {
    }
}
