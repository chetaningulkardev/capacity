package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.ActivityType;
import dev.chetaningulkar.capacity.model.Ceremony;
import dev.chetaningulkar.capacity.model.Member;
import dev.chetaningulkar.capacity.model.MemberActivity;
import dev.chetaningulkar.capacity.model.MemberCapacity;
import dev.chetaningulkar.capacity.model.Sprint;
import dev.chetaningulkar.capacity.model.SprintCapacity;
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
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;

/**
 * Unit tests for the capacity formula — the single most important calculation in the
 * product. Fast, dependency-free, and exhaustive over the deduction branches.
 *
 * <pre>
 *   gross      = workingDays × hoursPerDay × allocation
 *   deductions = leave + training + ceremonies + holidays
 *   net        = max(0, gross − deductions)
 *   effective  = net × focusFactor
 * </pre>
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("CapacityPlanningService")
class CapacityPlanningServiceTest {

    private static final long SPRINT_ID = 1L;
    private static final long TEAM_ID = 10L;
    private static final long MEMBER_ID = 100L;

    private static final LocalDate START = LocalDate.of(2026, 4, 1);
    private static final LocalDate END = LocalDate.of(2026, 4, 14);

    @Mock
    private PlanningDataService dataService;

    @Mock
    private HolidayService holidayService;

    @Mock
    private CapacityAdjustmentService adjustmentService;

    /** Unstubbed, so every team is reachable: scoping is exercised end to end elsewhere. */
    @Mock
    private TeamAccessService teamAccessService;

    @InjectMocks
    private CapacityPlanningService service;

    @BeforeEach
    void setUpDefaults() {
        // 10 working days × 8 hours = 80 gross hours at full allocation.
        givenSprint(10, 8, 0.85);
        given(fullTimeMember());
        when(dataService.getActivitiesForSprint(SPRINT_ID)).thenReturn(List.of());
        when(dataService.getCeremoniesForSprint(SPRINT_ID)).thenReturn(List.of());
        when(holidayService.countWorkingDayHolidays(anyLong(), any(), any())).thenReturn(0L);
        // No reserved hours and no per-day overrides unless a test says otherwise.
        when(adjustmentService.listReservedHours(SPRINT_ID)).thenReturn(List.of());
        when(adjustmentService.listOverrides(SPRINT_ID)).thenReturn(List.of());
    }

    @Nested
    @DisplayName("gross capacity")
    class GrossCapacity {

        @Test
        @DisplayName("is workingDays × hoursPerDay for a full-time member")
        void computesGrossForFullAllocation() {
            MemberCapacity row = firstRow();

            assertThat(row.grossHours()).isEqualTo(80.0);
        }

        @Test
        @DisplayName("scales down for a part-time member")
        void scalesGrossByAllocation() {
            given(new Member(MEMBER_ID, TEAM_ID, "Priya", 0.5));

            assertThat(firstRow().grossHours()).isEqualTo(40.0);
        }

        @Test
        @DisplayName("is zero when a member has no allocation")
        void handlesZeroAllocation() {
            given(new Member(MEMBER_ID, TEAM_ID, "On loan", 0.0));

            MemberCapacity row = firstRow();
            assertThat(row.grossHours()).isZero();
            assertThat(row.effectiveHours()).isZero();
        }
    }

    @Nested
    @DisplayName("deductions")
    class Deductions {

        @Test
        @DisplayName("subtracts leave hours")
        void subtractsLeave() {
            whenActivities(activity(ActivityType.LEAVE, 16));

            MemberCapacity row = firstRow();
            assertThat(row.leaveHours()).isEqualTo(16.0);
            assertThat(row.netHours()).isEqualTo(64.0);
        }

        @Test
        @DisplayName("subtracts training hours")
        void subtractsTraining() {
            whenActivities(activity(ActivityType.TRAINING, 8));

            MemberCapacity row = firstRow();
            assertThat(row.trainingHours()).isEqualTo(8.0);
            assertThat(row.netHours()).isEqualTo(72.0);
        }

        @Test
        @DisplayName("subtracts ceremony hours for every member")
        void subtractsCeremonies() {
            when(dataService.getCeremoniesForSprint(SPRINT_ID))
                    .thenReturn(List.of(new Ceremony(1L, SPRINT_ID, "Daily standup", 2.5),
                            new Ceremony(2L, SPRINT_ID, "Planning", 2.5)));

            MemberCapacity row = firstRow();
            assertThat(row.ceremonyHours()).isEqualTo(5.0);
            assertThat(row.netHours()).isEqualTo(75.0);
        }

        @Test
        @DisplayName("subtracts a full day per public holiday")
        void subtractsHolidays() {
            when(holidayService.countWorkingDayHolidays(anyLong(), any(), any())).thenReturn(2L);

            MemberCapacity row = firstRow();
            // 2 holidays × 8 hours × 100% allocation
            assertThat(row.holidayHours()).isEqualTo(16.0);
            assertThat(row.netHours()).isEqualTo(64.0);
        }

        @Test
        @DisplayName("scales holiday deduction by member allocation")
        void scalesHolidayByAllocation() {
            given(new Member(MEMBER_ID, TEAM_ID, "Priya", 0.5));
            when(holidayService.countWorkingDayHolidays(anyLong(), any(), any())).thenReturn(1L);

            assertThat(firstRow().holidayHours()).isEqualTo(4.0);
        }

        @Test
        @DisplayName("combines every deduction type")
        void combinesAllDeductions() {
            whenActivities(activity(ActivityType.LEAVE, 8), activity(ActivityType.TRAINING, 4));
            when(dataService.getCeremoniesForSprint(SPRINT_ID))
                    .thenReturn(List.of(new Ceremony(1L, SPRINT_ID, "Ceremonies", 5.0)));
            when(holidayService.countWorkingDayHolidays(anyLong(), any(), any())).thenReturn(1L);

            MemberCapacity row = firstRow();
            // 80 − 8 leave − 4 training − 5 ceremony − 8 holiday = 55
            assertThat(row.netHours()).isEqualTo(55.0);
        }

        @Test
        @DisplayName("never returns negative capacity when deductions exceed gross")
        void clampsNetAtZero() {
            whenActivities(activity(ActivityType.LEAVE, 200));

            MemberCapacity row = firstRow();
            assertThat(row.netHours()).isZero();
            assertThat(row.effectiveHours()).isZero();
        }

        @Test
        @DisplayName("ignores activities belonging to other members")
        void ignoresOtherMembersActivities() {
            when(dataService.getActivitiesForSprint(SPRINT_ID)).thenReturn(List.of(
                    new MemberActivity(1L, 999L, SPRINT_ID, ActivityType.LEAVE, 40, null)
            ));

            assertThat(firstRow().leaveHours()).isZero();
        }
    }

    @Nested
    @DisplayName("focus factor")
    class FocusFactor {

        @Test
        @DisplayName("applies to net hours to produce effective hours")
        void appliesFocusFactor() {
            MemberCapacity row = firstRow();

            // 80 net × 0.85 = 68
            assertThat(row.effectiveHours()).isEqualTo(68.0);
        }

        @Test
        @DisplayName("a focus factor of 1.0 leaves net hours untouched")
        void handlesFullFocusFactor() {
            givenSprint(10, 8, 1.0);

            assertThat(firstRow().effectiveHours()).isEqualTo(80.0);
        }

        @Test
        @DisplayName("is echoed back on the sprint summary")
        void reportsFocusFactor() {
            assertThat(capacity().focusFactor()).isEqualTo(0.85);
        }
    }

    @Nested
    @DisplayName("sprint totals")
    class SprintTotals {

        @Test
        @DisplayName("sums capacity across all members")
        void aggregatesAcrossMembers() {
            when(dataService.getMembersByTeam(TEAM_ID)).thenReturn(List.of(
                    new Member(1L, TEAM_ID, "Asha", 1.0),
                    new Member(2L, TEAM_ID, "Ben", 0.5)
            ));

            SprintCapacity capacity = capacity();

            assertThat(capacity.memberCapacities()).hasSize(2);
            assertThat(capacity.totalGrossHours()).isEqualTo(120.0);   // 80 + 40
            assertThat(capacity.totalEffectiveHours()).isEqualTo(102.0); // 120 × 0.85
        }

        @Test
        @DisplayName("returns zero totals for a team with no members")
        void handlesEmptyTeam() {
            when(dataService.getMembersByTeam(TEAM_ID)).thenReturn(List.of());

            SprintCapacity capacity = capacity();

            assertThat(capacity.memberCapacities()).isEmpty();
            assertThat(capacity.totalGrossHours()).isZero();
            assertThat(capacity.totalEffectiveHours()).isZero();
        }

        @Test
        @DisplayName("rounds monetary-style values to two decimals")
        void roundsToTwoDecimals() {
            givenSprint(10, 8, 0.333);

            // 80 × 0.333 = 26.64 exactly at 2dp
            assertThat(firstRow().effectiveHours()).isEqualTo(26.64);
        }
    }

    @Nested
    @DisplayName("lookups")
    class Lookups {

        @Test
        @DisplayName("throws 404 for an unknown sprint")
        void rejectsUnknownSprint() {
            when(dataService.getSprint(404L)).thenReturn(null);

            assertThatThrownBy(() -> service.requireSprint(404L))
                    .isInstanceOf(ResponseStatusException.class)
                    .hasMessageContaining("Sprint not found");
        }

        @Test
        @DisplayName("throws 404 for an unknown team")
        void rejectsUnknownTeam() {
            when(dataService.getTeam(404L)).thenReturn(null);

            assertThatThrownBy(() -> service.requireTeam(404L))
                    .isInstanceOf(ResponseStatusException.class)
                    .hasMessageContaining("Team not found");
        }

        @Test
        @DisplayName("throws 404 for an unknown member")
        void rejectsUnknownMember() {
            when(dataService.getMember(404L)).thenReturn(null);

            assertThatThrownBy(() -> service.requireMember(404L))
                    .isInstanceOf(ResponseStatusException.class)
                    .hasMessageContaining("Member not found");
        }
    }

    // ---------------- fixtures ----------------

    private void givenSprint(int workingDays, double hoursPerDay, double focusFactor) {
        when(dataService.getSprint(SPRINT_ID)).thenReturn(new Sprint(
                SPRINT_ID, TEAM_ID, "Sprint 1", START, END, workingDays, hoursPerDay, focusFactor));
    }

    private void given(Member member) {
        when(dataService.getMembersByTeam(TEAM_ID)).thenReturn(List.of(member));
    }

    private static Member fullTimeMember() {
        return new Member(MEMBER_ID, TEAM_ID, "Asha", 1.0);
    }

    private void whenActivities(MemberActivity... activities) {
        when(dataService.getActivitiesForSprint(SPRINT_ID)).thenReturn(List.of(activities));
    }

    private static MemberActivity activity(ActivityType type, double hours) {
        return new MemberActivity(1L, MEMBER_ID, SPRINT_ID, type, hours, null);
    }

    private SprintCapacity capacity() {
        return service.calculateSprintCapacity(SPRINT_ID);
    }

    private MemberCapacity firstRow() {
        return capacity().memberCapacities().get(0);
    }
}

