package dev.chetaningulkar.capacity.model;

/** How exposed a team is on one skill for one sprint (story 7.4). */
public enum SkillRisk {
    /** More than one person has it, and they are available. */
    COVERED,

    /** Exactly one person has it. The team is one resignation from losing it entirely. */
    SINGLE_POINT,

    /**
     * Nobody who has it is available this sprint.
     *
     * Distinct from SINGLE_POINT and worse: the skill is not merely fragile, it is absent
     * from the sprint being planned right now.
     */
    UNCOVERED
}
