package dev.chetaningulkar.capacity.model;

import java.util.List;

/**
 * A probabilistic completion forecast (story 7.3).
 *
 * Replaces the answer teams usually give — *"about three sprints"* — with one that carries
 * its own uncertainty. A single number implies a confidence nobody actually has: it is
 * derived from a handful of past sprints whose velocity varied, and quoting the average
 * hides exactly the variation that decides whether a date holds.
 *
 * @param backlogPoints        the work being forecast
 * @param sampleSprints        how many historical sprints the velocities came from
 * @param observedVelocities   those velocities, so a reader can judge the sample rather
 *                             than trust the output
 * @param percentiles          sprint counts at increasing confidence levels
 * @param trials               simulation runs behind the figures
 */
public record CompletionForecast(
        double backlogPoints,
        int sampleSprints,
        List<Double> observedVelocities,
        List<ForecastPercentile> percentiles,
        int trials
) {
    /**
     * @param confidence percentage of simulations that finished within {@code sprints}
     * @param sprints    the number of sprints needed at that confidence
     */
    public record ForecastPercentile(int confidence, int sprints) {
    }
}
