package dev.chetaningulkar.capacity.model;

/**
 * What a webhook fires on (story 7.9).
 *
 * A short, fixed list on purpose. A generic "notify me about anything" firehose gets muted
 * within a week, and a muted channel is worse than no channel: it looks like coverage.
 * Each of these is something a team would want interrupting them for.
 */
public enum WebhookEvent {
    /** A sprint has been committed beyond its capacity. */
    OVER_COMMITMENT,

    /** A sprint closed, with its delivered figures. */
    SPRINT_CLOSED,

    /** Another team recorded that it is blocked on this one. */
    DEPENDENCY_RAISED
}
