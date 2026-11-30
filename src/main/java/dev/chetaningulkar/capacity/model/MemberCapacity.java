package dev.chetaningulkar.capacity.model;

/**
 * Per-member capacity breakdown for a sprint.
 *
 * Every deduction is reported explicitly so a planner can see exactly where the hours
 * went, rather than being handed a single unexplained number.
 */
public record MemberCapacity(
        long memberId,
        String memberName,
        double grossHours,
        double leaveHours,
        double trainingHours,
        double ceremonyHours,
        /** Hours lost to team-wide public holidays falling inside the sprint. */
        double holidayHours,
        /** Hours held back for support, on-call or BAU rather than sprint work. */
        double reservedHours,
        double netHours,
        double effectiveHours
) {
    /** A breakdown from before reserved hours were part of the formula. */
    public MemberCapacity(long memberId, String memberName, double grossHours, double leaveHours,
                          double trainingHours, double ceremonyHours, double holidayHours,
                          double netHours, double effectiveHours) {
        this(memberId, memberName, grossHours, leaveHours, trainingHours, ceremonyHours, holidayHours,
                0.0, netHours, effectiveHours);
    }
}
