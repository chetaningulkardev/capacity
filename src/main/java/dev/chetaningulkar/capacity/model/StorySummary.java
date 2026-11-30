package dev.chetaningulkar.capacity.model;

/**
 * Sprint-level story totals, derived on read from the stories themselves.
 *
 * These replace the `committed_*` and `delivered_*` values that the UI used to type into
 * `localStorage` by hand. Because they are computed, the commitment shown on the velocity
 * chart can never disagree with the story list it came from.
 *
 * @param committedPoints every story in the sprint
 * @param deliveredPoints only stories in {@link StoryStatus#DONE}
 * @param progressPercent delivered as a share of committed, 0 when nothing is committed
 */
public record StorySummary(
        Long sprintId,
        int totalStories,
        int doneStories,
        double committedPoints,
        double deliveredPoints,
        double averageComplexity,
        double progressPercent
) {
}

