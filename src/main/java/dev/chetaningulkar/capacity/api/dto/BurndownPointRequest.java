package dev.chetaningulkar.capacity.api.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record BurndownPointRequest(
        @NotNull LocalDate date,
        @DecimalMin("0.0") double remainingPoints
) {
}
