package dev.chetaningulkar.capacity.model;

/**
 * Whether a sprint has committed to more than it can deliver.
 *
 * Derived on read from the sprint's own stories and its capacity, so the answer cannot
 * drift from either. The point is to catch over-commitment at planning, when it can still
 * be fixed, rather than at review when it has already cost the team a sprint.
 *
 * @param committedPoints  every story in the sprint
 * @param capacityPoints   effective hours converted at the team's hours-per-point
 * @param utilisationPercent committed as a share of capacity, 0 when there is no capacity
 * @param level            OK below the warning threshold, AT_RISK approaching it,
 *                         OVERCOMMITTED beyond capacity
 * @param message          a sentence a planner can act on, not a bare number
 */
public record CommitmentHealth(
        long sprintId,
        double committedPoints,
        double capacityPoints,
        double utilisationPercent,
        CommitmentLevel level,
        String message
) {
}
