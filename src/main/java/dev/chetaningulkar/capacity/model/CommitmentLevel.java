package dev.chetaningulkar.capacity.model;

/** How a sprint's commitment compares with the capacity behind it. */
public enum CommitmentLevel {
    /** No stories yet, or no capacity to judge them against. */
    UNKNOWN,
    OK,
    AT_RISK,
    OVERCOMMITTED
}
