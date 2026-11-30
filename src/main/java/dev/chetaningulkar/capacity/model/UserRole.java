package dev.chetaningulkar.capacity.model;

/** PLANNER may write; VIEWER is read-only. Mirrored by the Spring Security roles. */
public enum UserRole {
    PLANNER,
    VIEWER
}
