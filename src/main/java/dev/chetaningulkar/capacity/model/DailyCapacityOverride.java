package dev.chetaningulkar.capacity.model;

import java.time.LocalDate;

/** Replaces the sprint's standard hours for one member on one day. */
public record DailyCapacityOverride(long id, long sprintId, long memberId, LocalDate date, double hours) {
}
