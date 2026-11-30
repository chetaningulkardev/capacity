package dev.chetaningulkar.capacity.model;

/** Where a cross-team dependency stands (story 7.6). */
public enum DependencyStatus {
    /** Still waiting. */
    OPEN,

    /** The blocking team delivered. */
    RESOLVED,

    /**
     * No longer needed — the work was descoped or routed around.
     *
     * Kept distinct from RESOLVED so "how often does this team actually unblock us?"
     * stays an answerable question rather than being flattered by abandoned requests.
     */
    CANCELLED
}
