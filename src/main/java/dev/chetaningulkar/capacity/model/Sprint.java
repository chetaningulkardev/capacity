package dev.chetaningulkar.capacity.model;

import java.time.LocalDate;

public record Sprint(
        long id,
        long teamId,
        String name,
        LocalDate startDate,
        LocalDate endDate,
        int workingDays,
        double hoursPerDay,
        double focusFactor,
        /** What the team set out to achieve. Optional, but shown wherever the sprint is. */
        String goal,
        SprintStatus status,
        /**
         * The row version the client read.
         *
         * Sending it back on an update is what turns a lost update into a visible 409:
         * without it, two planners editing the same sprint both succeed and the first
         * one's changes disappear without a trace.
         */
        long version
) {
    public Sprint(long id, long teamId, String name, LocalDate startDate, LocalDate endDate,
                  int workingDays, double hoursPerDay, double focusFactor,
                  String goal, SprintStatus status) {
        this(id, teamId, name, startDate, endDate, workingDays, hoursPerDay, focusFactor, goal, status, 0L);
    }

    /** A sprint before anyone has recorded a goal, so it is still being planned. */
    public Sprint(long id, long teamId, String name, LocalDate startDate, LocalDate endDate,
                  int workingDays, double hoursPerDay, double focusFactor) {
        this(id, teamId, name, startDate, endDate, workingDays, hoursPerDay, focusFactor,
                null, SprintStatus.PLANNING);
    }
}
