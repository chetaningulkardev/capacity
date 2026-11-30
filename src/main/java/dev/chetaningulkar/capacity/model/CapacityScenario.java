package dev.chetaningulkar.capacity.model;

import java.util.List;
import java.util.Set;

/**
 * A hypothetical change to a sprint, used to answer "what if?" without saving anything.
 *
 * Story 7.2. The question a planner actually asks — *"what happens if Priya takes the
 * second week off?"* — has no answer in a spreadsheet short of copying the whole sheet and
 * editing the copy, which is how the copy silently becomes the plan. Here the answer is
 * computed and discarded.
 *
 * @param absentMembers  members treated as entirely unavailable, for the case where
 *                       somebody leaves the team or is pulled onto an incident
 * @param extraLeave     additional leave hours to apply on top of what is already recorded
 * @param focusFactor    a replacement focus factor, for asking what a more or less
 *                       optimistic assumption would mean; null keeps the sprint's own
 * @param extraMembers   people not on the team yet, to size the effect of hiring or
 *                       borrowing someone
 */
public record CapacityScenario(
        Set<Long> absentMembers,
        List<LeaveChange> extraLeave,
        Double focusFactor,
        List<HypotheticalMember> extraMembers
) {
    public CapacityScenario {
        absentMembers = absentMembers == null ? Set.of() : Set.copyOf(absentMembers);
        extraLeave = extraLeave == null ? List.of() : List.copyOf(extraLeave);
        extraMembers = extraMembers == null ? List.of() : List.copyOf(extraMembers);
    }

    /** Extra leave for one member, in hours. */
    public record LeaveChange(long memberId, double hours) {
    }

    /** Somebody who is not on the team, described well enough to cost them. */
    public record HypotheticalMember(String name, double allocationPercent) {
    }

    /** True when nothing was actually asked, so the scenario equals the plan. */
    public boolean isEmpty() {
        return absentMembers.isEmpty() && extraLeave.isEmpty() && extraMembers.isEmpty()
                && focusFactor == null;
    }
}
