package dev.chetaningulkar.capacity.service;

/**
 * Hours and points are reported to two decimals everywhere — capacity rows, sprint totals
 * and story summaries — so the rounding rule is defined once instead of per service.
 */
final class Rounding {

    private Rounding() {
    }

    static double to2dp(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
