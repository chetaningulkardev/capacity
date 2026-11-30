package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.Member;
import dev.chetaningulkar.capacity.model.Sprint;
import dev.chetaningulkar.capacity.model.Team;
import dev.chetaningulkar.capacity.persistence.entity.MemberEntity;
import dev.chetaningulkar.capacity.persistence.entity.SprintEntity;
import dev.chetaningulkar.capacity.persistence.entity.TeamEntity;
import dev.chetaningulkar.capacity.persistence.repository.BurndownPointRepository;
import dev.chetaningulkar.capacity.persistence.repository.CeremonyRepository;
import dev.chetaningulkar.capacity.persistence.repository.DailyCapacityOverrideRepository;
import dev.chetaningulkar.capacity.persistence.repository.ReservedHoursRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintCommitmentRepository;
import dev.chetaningulkar.capacity.persistence.repository.TeamSettingsRepository;
import dev.chetaningulkar.capacity.persistence.repository.MemberActivityRepository;
import dev.chetaningulkar.capacity.persistence.repository.MemberRepository;
import dev.chetaningulkar.capacity.persistence.repository.PublicHolidayRepository;
import dev.chetaningulkar.capacity.persistence.repository.RetroActionRepository;
import dev.chetaningulkar.capacity.persistence.repository.RiskRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintRepository;
import dev.chetaningulkar.capacity.persistence.repository.StoryRepository;
import dev.chetaningulkar.capacity.persistence.repository.TeamRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Unit tests for the service-layer invariants.
 *
 * Bean Validation only protects the HTTP entry point, so these rules are asserted here —
 * any caller of the service, not just a controller, must be unable to persist a blank
 * name, an out-of-range allocation, or an impossible sprint.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("PlanningDataService")
class PlanningDataServiceTest {

    private static final long TEAM_ID = 10L;
    private static final long MEMBER_ID = 100L;
    private static final long SPRINT_ID = 1L;

    private static final LocalDate START = LocalDate.of(2026, 4, 1);
    private static final LocalDate END = LocalDate.of(2026, 4, 14);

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
    private ReservedHoursRepository reservedHoursRepository;
    @Mock
    private DailyCapacityOverrideRepository dailyCapacityOverrideRepository;
    @Mock
    private BurndownPointRepository burndownPointRepository;
    @Mock
    private SprintCommitmentRepository sprintCommitmentRepository;
    @Mock
    private TeamSettingsRepository teamSettingsRepository;
    @Mock
    private AuditService auditService;

    /** Unstubbed, so accessibleTeamIds() returns null: unrestricted, as before scoping. */
    @Mock
    private TeamAccessService teamAccessService;

    /**
     * Teams now carry a workspace (story 7.10), so the service resolves one on create.
     * Mocked rather than stubbed with a value: this test is about name handling, and the
     * workspace it lands in is another test's subject.
     */
    @Mock
    private WorkspaceService workspaceService;

    @InjectMocks
    private PlanningDataService service;

    private TeamEntity team;

    @BeforeEach
    void setUpDefaults() {
        team = new TeamEntity();
        team.setId(TEAM_ID);
        team.setName("Platform");

        when(teamRepository.findById(TEAM_ID)).thenReturn(Optional.of(team));
        when(teamRepository.save(any())).thenAnswer(invocation -> {
            TeamEntity entity = invocation.getArgument(0);
            if (entity.getId() == null) {
                entity.setId(TEAM_ID);
            }
            return entity;
        });
        when(memberRepository.save(any())).thenAnswer(invocation -> {
            MemberEntity entity = invocation.getArgument(0);
            if (entity.getId() == null) {
                entity.setId(MEMBER_ID);
            }
            return entity;
        });
        when(sprintRepository.save(any())).thenAnswer(invocation -> {
            SprintEntity entity = invocation.getArgument(0);
            if (entity.getId() == null) {
                entity.setId(SPRINT_ID);
            }
            return entity;
        });
    }

    @Nested
    @DisplayName("team names")
    class TeamNames {

        @Test
        @DisplayName("are trimmed before they are stored")
        void trimsTeamName() {
            Team saved = service.saveTeam("  Platform Team  ");

            assertThat(saved.name()).isEqualTo("Platform Team");
        }

        @Test
        @DisplayName("cannot be blank")
        void rejectsBlankTeamName() {
            assertBadRequest(() -> service.saveTeam("   "), "Team name is required");
            verify(teamRepository, never()).save(any());
        }

        @Test
        @DisplayName("cannot be null")
        void rejectsNullTeamName() {
            assertBadRequest(() -> service.saveTeam(null), "Team name is required");
            verify(teamRepository, never()).save(any());
        }

        @Test
        @DisplayName("are trimmed on rename too")
        void trimsTeamNameOnUpdate() {
            assertThat(service.updateTeam(TEAM_ID, "  Renamed  ").name()).isEqualTo("Renamed");
        }

        @Test
        @DisplayName("cannot be blanked by a rename")
        void rejectsBlankRename() {
            assertBadRequest(() -> service.updateTeam(TEAM_ID, " "), "Team name is required");
            verify(teamRepository, never()).save(any());
        }
    }

    @Nested
    @DisplayName("member allocation")
    class MemberAllocation {

        @Test
        @DisplayName("accepts the full 0..1 range")
        void acceptsValidAllocation() {
            Member member = service.saveMember(TEAM_ID, "Asha", 1.0);

            assertThat(member.allocationPercent()).isEqualTo(1.0);
            assertThat(member.name()).isEqualTo("Asha");
        }

        @Test
        @DisplayName("rejects an allocation above 100%")
        void rejectsAllocationAboveOne() {
            assertBadRequest(() -> service.saveMember(TEAM_ID, "Asha", 1.5),
                    "Allocation percent must be between 0.0 and 1.0");
            verify(memberRepository, never()).save(any());
        }

        @Test
        @DisplayName("rejects a negative allocation")
        void rejectsNegativeAllocation() {
            assertBadRequest(() -> service.saveMember(TEAM_ID, "Asha", -0.1),
                    "Allocation percent must be between 0.0 and 1.0");
            verify(memberRepository, never()).save(any());
        }

        @Test
        @DisplayName("rejects an out-of-range allocation on update")
        void rejectsInvalidAllocationOnUpdate() {
            MemberEntity existing = new MemberEntity();
            existing.setId(MEMBER_ID);
            existing.setTeam(team);
            existing.setName("Asha");
            existing.setAllocationPercent(1.0);
            when(memberRepository.findById(MEMBER_ID)).thenReturn(Optional.of(existing));

            assertBadRequest(() -> service.updateMember(MEMBER_ID, "Asha", 2.0),
                    "Allocation percent must be between 0.0 and 1.0");
            verify(memberRepository, never()).save(any());
        }

        @Test
        @DisplayName("rejects a blank member name")
        void rejectsBlankMemberName() {
            assertBadRequest(() -> service.saveMember(TEAM_ID, "  ", 0.5), "Member name is required");
            verify(memberRepository, never()).save(any());
        }
    }

    @Nested
    @DisplayName("sprint invariants")
    class SprintInvariants {

        @Test
        @DisplayName("accepts a well-formed sprint")
        void acceptsValidSprint() {
            Sprint saved = service.saveSprint(sprint(START, END, 10, 8, 0.85));

            assertThat(saved.workingDays()).isEqualTo(10);
            assertThat(saved.focusFactor()).isEqualTo(0.85);
        }

        @Test
        @DisplayName("rejects a sprint that ends before it starts")
        void rejectsInvertedDates() {
            assertBadRequest(() -> service.saveSprint(sprint(END, START, 10, 8, 0.85)),
                    "Sprint end date must be on or after start date");
            verify(sprintRepository, never()).save(any());
        }

        @Test
        @DisplayName("rejects a sprint with no working days")
        void rejectsZeroWorkingDays() {
            assertBadRequest(() -> service.saveSprint(sprint(START, END, 0, 8, 0.85)),
                    "Working days must be at least 1");
            verify(sprintRepository, never()).save(any());
        }

        @Test
        @DisplayName("rejects a sprint with less than one hour per day")
        void rejectsTinyHoursPerDay() {
            assertBadRequest(() -> service.saveSprint(sprint(START, END, 10, 0, 0.85)),
                    "Hours per day must be at least 1.0");
            verify(sprintRepository, never()).save(any());
        }

        @Test
        @DisplayName("rejects a focus factor outside 0.1..1.0")
        void rejectsInvalidFocusFactor() {
            assertBadRequest(() -> service.saveSprint(sprint(START, END, 10, 8, 0.0)),
                    "Focus factor must be between 0.1 and 1.0");
            assertBadRequest(() -> service.saveSprint(sprint(START, END, 10, 8, 1.5)),
                    "Focus factor must be between 0.1 and 1.0");
            verify(sprintRepository, never()).save(any());
        }

        @Test
        @DisplayName("rejects an invalid update to an existing sprint")
        void rejectsInvalidSprintUpdate() {
            SprintEntity existing = new SprintEntity();
            existing.setId(SPRINT_ID);
            existing.setTeam(team);
            existing.setName("Sprint 1");
            existing.setStartDate(START);
            existing.setEndDate(END);
            existing.setWorkingDays(10);
            existing.setHoursPerDay(8);
            existing.setFocusFactor(0.85);
            when(sprintRepository.findById(SPRINT_ID)).thenReturn(Optional.of(existing));

            assertBadRequest(() -> service.updateSprint(SPRINT_ID, "Sprint 1", END, START, 10, 8, 0.85),
                    "Sprint end date must be on or after start date");
            verify(sprintRepository, never()).save(any());
        }
    }

    // ---------------- fixtures ----------------

    private static Sprint sprint(LocalDate start, LocalDate end, int workingDays,
                                 double hoursPerDay, double focusFactor) {
        return new Sprint(0, TEAM_ID, "Sprint 1", start, end, workingDays, hoursPerDay, focusFactor);
    }

    private static void assertBadRequest(Runnable action, String expectedReason) {
        assertThatThrownBy(action::run)
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining(expectedReason)
                .extracting(exception -> ((ResponseStatusException) exception).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }
}
