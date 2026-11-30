package dev.chetaningulkar.capacity.model;

public record SprintCommitment(
        long id,
        long sprintId,
        String teamName,
        String scope,
        double committedPoints,
        Confidence confidence,
        String remarksJira,
        /** Capacity the team had, in hours; the report shows story points derived from it. */
        double capacityHours,
        /** Work carried in from the previous sprint, described in the team's own words. */
        String overspill,
        /** What the team still needs from somebody else before it can deliver. */
        String todoSupport,
        int position
) {
}
