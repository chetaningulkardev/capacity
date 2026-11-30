package dev.chetaningulkar.capacity.model;

/**
 * Where a story sits in the sprint workflow.
 *
 * Only {@link #DONE} counts towards delivered points, which is what keeps velocity
 * honest: a story that is "nearly done" contributes nothing.
 */
public enum StoryStatus {
    TODO,
    IN_PROGRESS,
    DONE
}

