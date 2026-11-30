package dev.chetaningulkar.capacity.model;

/**
 * A team's planning defaults.
 *
 * These used to be global browser preferences, which meant two planners could derive
 * different numbers from identical server data. They belong to the team.
 */
public record TeamSettings(
        long teamId,
        double focusFactor,
        double hoursPerDay,
        int workingDays,
        double hoursPerPoint
) {
}
