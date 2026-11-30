package dev.chetaningulkar.capacity.demo;

import dev.chetaningulkar.capacity.model.StoryStatus;
import dev.chetaningulkar.capacity.service.WorkspaceService;
import dev.chetaningulkar.capacity.persistence.entity.CeremonyEntity;
import dev.chetaningulkar.capacity.persistence.entity.MemberActivityEntity;
import dev.chetaningulkar.capacity.persistence.entity.MemberEntity;
import dev.chetaningulkar.capacity.persistence.entity.PublicHolidayEntity;
import dev.chetaningulkar.capacity.persistence.entity.RetroActionEntity;
import dev.chetaningulkar.capacity.persistence.entity.RiskEntity;
import dev.chetaningulkar.capacity.persistence.entity.SprintEntity;
import dev.chetaningulkar.capacity.persistence.entity.StoryEntity;
import dev.chetaningulkar.capacity.persistence.entity.TeamEntity;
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
import org.springframework.data.jpa.repository.JpaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * The demo dataset is the first thing a reviewer sees, so it has to obey the same rules
 * the API enforces: no leave on a weekend or outside its sprint, no impossible sprint, and
 * no story the database CHECK constraints would reject.
 *
 * The seeder runs here against mocked repositories, so these tests assert the shape of the
 * seeded data itself rather than the persistence plumbing.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("DemoDataSeeder")
class DemoDataSeederTest {

    @Mock
    private TeamRepository teamRepository;
    @Mock
    private MemberRepository memberRepository;
    @Mock
    private SprintRepository sprintRepository;
    @Mock
    private MemberActivityRepository memberActivityRepository;
    @Mock
    private CeremonyRepository ceremonyRepository;
    @Mock
    private RiskRepository riskRepository;
    @Mock
    private RetroActionRepository retroActionRepository;
    @Mock
    private PublicHolidayRepository publicHolidayRepository;
    @Mock
    private StoryRepository storyRepository;
    @Mock
    private BurndownPointRepository burndownPointRepository;
    @Mock
    private SprintCommitmentRepository sprintCommitmentRepository;
    @Mock
    private SprintDependencyRepository sprintDependencyRepository;

    /**
     * Teams carry a workspace now (story 7.10). Mocked, so this stays a test of what the
     * seeder writes — that it writes it against a real schema is `DemoDataSeedingTest`,
     * which exists because this one cannot see a constraint violation through a stub.
     */
    @Mock
    private WorkspaceService workspaceService;

    @InjectMocks
    private DemoDataSeeder seeder;

    @BeforeEach
    void seedIntoAnEmptyDatabase() {
        AtomicLong teamIds = new AtomicLong(1);
        AtomicLong memberIds = new AtomicLong(1);
        AtomicLong sprintIds = new AtomicLong(1);

        when(teamRepository.findByNameIgnoreCase(any())).thenReturn(Optional.empty());
        when(teamRepository.save(any())).thenAnswer(invocation -> {
            TeamEntity entity = invocation.getArgument(0);
            entity.setId(teamIds.getAndIncrement());
            return entity;
        });
        when(memberRepository.save(any())).thenAnswer(invocation -> {
            MemberEntity entity = invocation.getArgument(0);
            entity.setId(memberIds.getAndIncrement());
            return entity;
        });
        when(sprintRepository.save(any())).thenAnswer(invocation -> {
            SprintEntity entity = invocation.getArgument(0);
            entity.setId(sprintIds.getAndIncrement());
            return entity;
        });
        when(sprintRepository.findByTeamIdOrderByIdAsc(anyLong())).thenReturn(List.of());
        when(publicHolidayRepository.existsByTeamIdAndDate(anyLong(), any())).thenReturn(false);
        when(burndownPointRepository.findBySprintIdOrderByPointDateAsc(anyLong())).thenReturn(List.of());
        when(sprintCommitmentRepository.findBySprintIdOrderByPositionAscIdAsc(anyLong())).thenReturn(List.of());
        when(sprintDependencyRepository.findForTeam(anyLong())).thenReturn(List.of());

        seeder.run(null);
    }

    @Nested
    @DisplayName("teams and members")
    class TeamsAndMembers {

        @Test
        @DisplayName("creates both demo squads")
        void createsBothSquads() {
            assertThat(savedTeams())
                    .extracting(TeamEntity::getName)
                    .containsExactly("Customer Experience", "Cloud Platform");
        }

        @Test
        @DisplayName("every member has a name and an allocation the database would accept")
        void membersAreValid() {
            List<MemberEntity> members = savedMembers();

            assertThat(members).hasSizeGreaterThanOrEqualTo(10);
            assertThat(members).allSatisfy(member -> {
                assertThat(member.getName()).isNotBlank();
                assertThat(member.getTeam()).isNotNull();
                assertThat(member.getAllocationPercent()).isBetween(0.0, 1.0);
            });
        }

        @Test
        @DisplayName("includes part-time members, so allocation actually matters")
        void includesPartTimeMembers() {
            assertThat(savedMembers()).anyMatch(member -> member.getAllocationPercent() < 1.0);
        }
    }

    @Nested
    @DisplayName("sprints")
    class Sprints {

        @Test
        @DisplayName("never end before they start and always have working days")
        void sprintsAreWellFormed() {
            List<SprintEntity> sprints = savedSprints();

            assertThat(sprints).hasSizeGreaterThanOrEqualTo(6);
            assertThat(sprints).allSatisfy(sprint -> {
                assertThat(sprint.getName()).isNotBlank();
                assertThat(sprint.getGoal()).isNotBlank();
                assertThat(sprint.getEndDate()).isAfterOrEqualTo(sprint.getStartDate());
                assertThat(sprint.getWorkingDays()).isPositive();
                assertThat(sprint.getHoursPerDay()).isGreaterThanOrEqualTo(1.0);
                assertThat(sprint.getFocusFactor()).isBetween(0.1, 1.0);
                assertThat(sprint.getStartDate().getDayOfWeek()).isEqualTo(DayOfWeek.MONDAY);
            });
        }

        @Test
        @DisplayName("cover history, an in-flight sprint and a planned one")
        void coversPastPresentAndFuture() {
            List<SprintEntity> sprints = savedSprints();
            LocalDate today = LocalDate.now();

            assertThat(sprints).anyMatch(sprint -> sprint.getEndDate().isBefore(today));
            assertThat(sprints).anyMatch(sprint ->
                    !sprint.getStartDate().isAfter(today) && !sprint.getEndDate().isBefore(today));
            assertThat(sprints).anyMatch(sprint -> sprint.getStartDate().isAfter(today));
        }

        @Test
        @DisplayName("every sprint gets ceremonies, so ceremony hours are never zero")
        void everySprintHasCeremonies() {
            List<CeremonyEntity> ceremonies = savedCeremonies();

            assertThat(ceremonies).allSatisfy(ceremony -> {
                assertThat(ceremony.getName()).isNotBlank();
                assertThat(ceremony.getHoursPerMember()).isPositive();
            });
            assertThat(ceremonies).extracting(ceremony -> ceremony.getSprint().getId())
                    .containsAll(savedSprints().stream().map(SprintEntity::getId).toList());
        }
    }

    @Nested
    @DisplayName("stories")
    class Stories {

        @Test
        @DisplayName("satisfy the database CHECK constraints on points and complexity")
        void storiesAreValid() {
            List<StoryEntity> stories = savedStories();

            assertThat(stories).hasSizeGreaterThanOrEqualTo(30);
            assertThat(stories).allSatisfy(story -> {
                assertThat(story.getTitle()).isNotBlank().hasSizeLessThanOrEqualTo(500);
                assertThat(story.getAcceptance()).hasSizeLessThanOrEqualTo(1000);
                assertThat(story.getStoryPoints()).isGreaterThanOrEqualTo(0.5);
                assertThat(story.getComplexity()).isBetween(1, 5);
                assertThat(story.getSprint()).isNotNull();
            });
        }

        @Test
        @DisplayName("an assignee always belongs to the team that owns the sprint")
        void assigneesNeverCrossTeams() {
            assertThat(savedStories())
                    .filteredOn(story -> story.getMember() != null)
                    .allSatisfy(story -> assertThat(story.getMember().getTeam().getId())
                            .isEqualTo(story.getSprint().getTeam().getId()));
        }

        @Test
        @DisplayName("include unassigned work, so the null-assignee path is exercised")
        void includeUnassignedStories() {
            assertThat(savedStories()).anyMatch(story -> story.getMember() == null);
        }

        @Test
        @DisplayName("cover every status, so velocity and burndown have a real curve")
        void coverEveryStatus() {
            List<StoryEntity> stories = savedStories();

            assertThat(stories).anyMatch(story -> story.getStatus() == StoryStatus.DONE);
            assertThat(stories).anyMatch(story -> story.getStatus() == StoryStatus.IN_PROGRESS);
            assertThat(stories).anyMatch(story -> story.getStatus() == StoryStatus.TODO);
        }
    }

    @Nested
    @DisplayName("leave and training")
    class Activities {

        @Test
        @DisplayName("never fall on a weekend — the API rejects those dates")
        void activitiesAreOnWeekdays() {
            assertThat(savedActivities())
                    .isNotEmpty()
                    .allSatisfy(activity -> assertThat(activity.getActivityDate().getDayOfWeek())
                            .isNotIn(DayOfWeek.SATURDAY, DayOfWeek.SUNDAY));
        }

        @Test
        @DisplayName("always fall inside their own sprint, for a member of that team")
        void activitiesAreInsideTheirSprint() {
            assertThat(savedActivities()).allSatisfy(activity -> {
                SprintEntity sprint = activity.getSprint();
                assertThat(activity.getActivityDate()).isBetween(sprint.getStartDate(), sprint.getEndDate());
                assertThat(activity.getHours()).isGreaterThanOrEqualTo(0.25);
                assertThat(activity.getMember().getTeam().getId()).isEqualTo(sprint.getTeam().getId());
            });
        }

        @Test
        @DisplayName("never land on a seeded public holiday, which would deduct the day twice")
        void activitiesAvoidPublicHolidays() {
            Set<String> holidays = savedHolidays().stream()
                    .map(holiday -> holiday.getTeam().getName() + "@" + holiday.getDate())
                    .collect(Collectors.toSet());

            assertThat(savedActivities()).allSatisfy(activity -> assertThat(
                    activity.getSprint().getTeam().getName() + "@" + activity.getActivityDate())
                    .isNotIn(holidays));
        }

        @Test
        @DisplayName("never book a member more hours in a day than the sprint plans for one")
        void activitiesRespectTheDailyCap() {
            Map<String, Double> hoursPerMemberDay = new HashMap<>();
            for (MemberActivityEntity activity : savedActivities()) {
                String key = activity.getMember().getName() + "@" + activity.getActivityDate();
                hoursPerMemberDay.merge(key, activity.getHours(), Double::sum);
            }

            double maxHoursPerDay = savedSprints().stream()
                    .mapToDouble(SprintEntity::getHoursPerDay)
                    .max()
                    .orElse(8.0);
            assertThat(hoursPerMemberDay.values()).allSatisfy(hours ->
                    assertThat(hours).isLessThanOrEqualTo(maxHoursPerDay));
        }
    }

    @Nested
    @DisplayName("holidays")
    class Holidays {

        @Test
        @DisplayName("include a working-day holiday that genuinely reduces capacity")
        void includeAWorkingDayHoliday() {
            assertThat(savedHolidays())
                    .anyMatch(holiday -> holiday.getDate().getDayOfWeek().getValue() <= 5);
        }

        @Test
        @DisplayName("include a weekend holiday — the case the formula deliberately ignores")
        void includeAWeekendHoliday() {
            assertThat(savedHolidays())
                    .anyMatch(holiday -> holiday.getDate().getDayOfWeek().getValue() > 5);
        }

        @Test
        @DisplayName("are unique per team and date")
        void areUniquePerTeamAndDate() {
            assertThat(savedHolidays())
                    .extracting(holiday -> holiday.getTeam().getId() + "@" + holiday.getDate())
                    .doesNotHaveDuplicates();
        }
    }

    @Nested
    @DisplayName("governance")
    class Governance {

        @Test
        @DisplayName("seeds risks with an impact and a probability")
        void seedsRisks() {
            assertThat(savedRisks())
                    .isNotEmpty()
                    .allSatisfy(risk -> {
                        assertThat(risk.getDescription()).isNotBlank().hasSizeLessThanOrEqualTo(1000);
                        assertThat(risk.getImpact()).isNotNull();
                        assertThat(risk.getProbability()).isNotNull();
                    });
        }

        @Test
        @DisplayName("seeds retro actions, both open and closed")
        void seedsRetroActions() {
            List<RetroActionEntity> actions = savedRetroActions();

            assertThat(actions).isNotEmpty().allSatisfy(action -> {
                assertThat(action.getItem()).isNotBlank();
                assertThat(action.getCategory()).isNotBlank();
                assertThat(action.getOwner()).isNotBlank();
            });
            assertThat(actions).anyMatch(RetroActionEntity::isDone);
            assertThat(actions).anyMatch(action -> !action.isDone());
        }
    }

    @Nested
    @DisplayName("repeat starts")
    class RepeatStarts {

        @Test
        @DisplayName("adopt a team that already exists rather than colliding with its unique name")
        void adoptsAnExistingTeam() {
            TeamEntity existingProductDelivery = existingTeam(98L, "Customer Experience");
            TeamEntity existingPlatformEngineering = existingTeam(99L, "Cloud Platform");
            when(teamRepository.findByNameIgnoreCase("Customer Experience")).thenReturn(Optional.of(existingProductDelivery));
            when(teamRepository.findByNameIgnoreCase("Cloud Platform"))
                    .thenReturn(Optional.of(existingPlatformEngineering));
            int teamsCreatedByFirstRun = savedTeams().size();

            seeder.run(null);

            assertThat(savedTeams()).hasSize(teamsCreatedByFirstRun);
            verify(teamRepository, never()).delete(any());
        }

        @Test
        @DisplayName("do not duplicate squad data once the in-flight sprint exists")
        void skipsWhenAlreadySeeded() {
            when(sprintRepository.findByTeamIdOrderByIdAsc(anyLong())).thenReturn(List.of(
                    existingSprint("Sprint 25 — Release Readiness"),
                    existingSprint("Platform 16 — Service Reliability")));
            int storiesAfterFirstRun = savedStories().size();

            seeder.run(null);

            assertThat(savedStories()).hasSize(storiesAfterFirstRun);
        }
    }

    // ---------------- helpers ----------------

    private static TeamEntity existingTeam(long id, String name) {
        TeamEntity team = new TeamEntity();
        team.setId(id);
        team.setName(name);
        return team;
    }

    private static SprintEntity existingSprint(String name) {
        SprintEntity sprint = new SprintEntity();
        sprint.setId(1L);
        sprint.setName(name);
        return sprint;
    }

    /** Every assertion below inspects what the seeder handed to a repository, so one captor helper serves them all. */
    private <T> List<T> saved(JpaRepository<T, Long> repository, Class<T> type) {
        ArgumentCaptor<T> captor = ArgumentCaptor.forClass(type);
        verify(repository, atLeastOnce()).save(captor.capture());
        return captor.getAllValues();
    }

    private List<TeamEntity> savedTeams() {
        return saved(teamRepository, TeamEntity.class);
    }

    private List<MemberEntity> savedMembers() {
        return saved(memberRepository, MemberEntity.class);
    }

    private List<SprintEntity> savedSprints() {
        return saved(sprintRepository, SprintEntity.class);
    }

    private List<CeremonyEntity> savedCeremonies() {
        return saved(ceremonyRepository, CeremonyEntity.class);
    }

    private List<StoryEntity> savedStories() {
        return saved(storyRepository, StoryEntity.class);
    }

    private List<MemberActivityEntity> savedActivities() {
        return saved(memberActivityRepository, MemberActivityEntity.class);
    }

    private List<PublicHolidayEntity> savedHolidays() {
        return saved(publicHolidayRepository, PublicHolidayEntity.class);
    }

    private List<RiskEntity> savedRisks() {
        return saved(riskRepository, RiskEntity.class);
    }

    private List<RetroActionEntity> savedRetroActions() {
        return saved(retroActionRepository, RetroActionEntity.class);
    }
}
