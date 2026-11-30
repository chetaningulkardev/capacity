package dev.chetaningulkar.capacity.api.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import dev.chetaningulkar.capacity.model.SprintStatus;

import java.time.LocalDate;

public record CreateSprintRequest(
        @NotBlank @Size(max = 255) String name,
        @NotNull LocalDate startDate,
        @NotNull LocalDate endDate,
        @Min(1) int workingDays,
        @DecimalMin("1.0") double hoursPerDay,
        @DecimalMin("0.1") @DecimalMax("1.0") Double focusFactor,
        @Size(max = 1000) String goal,
        SprintStatus status,

        /** The version the client read, or {@code null} to skip the lost-update check. */
        Long version
) {
}

