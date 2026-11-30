package dev.chetaningulkar.capacity.model;

import java.util.List;

/**
 * Retrospective input backed by data rather than recollection (story 7.8).
 *
 * Each figure answers a question teams argue about from memory: did we plan well, did work
 * spill, did scope move under us. All three are derived from records the application
 * already keeps — nothing here asks anybody to fill in a form.
 *
 * @param planningAccuracy delivered points as a percentage of committed, averaged across
 *                         closed sprints. Above 100 means the team consistently under-commits
 * @param spilloverRate    percentage of committed points that did not finish
 * @param churnRate        percentage of stories added *after* the sprint started, which is
 *                         the number that explains a good team missing its commitment
 * @param sprints          the per-sprint figures, so a single bad sprint is visible as one
 *                         bad sprint rather than hidden in an average
 */
public record TeamHealth(
        double planningAccuracy,
        double spilloverRate,
        double churnRate,
        int sprintsAnalysed,
        List<SprintHealth> sprints
) {
    /**
     * @param addedAfterStart stories created after the sprint's start date
     */
    public record SprintHealth(
            long sprintId,
            String sprintName,
            double committedPoints,
            double deliveredPoints,
            double planningAccuracy,
            int totalStories,
            int addedAfterStart
    ) {
    }
}
