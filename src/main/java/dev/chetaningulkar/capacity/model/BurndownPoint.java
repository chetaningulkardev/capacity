package dev.chetaningulkar.capacity.model;

import java.time.LocalDate;

public record BurndownPoint(long id, long sprintId, LocalDate date, double remainingPoints) {
}
