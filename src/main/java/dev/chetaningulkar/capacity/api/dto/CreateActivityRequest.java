package dev.chetaningulkar.capacity.api.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record CreateActivityRequest(
        @Min(1) long memberId,
        @DecimalMin("0.25") @DecimalMax("24.0") double hours,
        @NotNull LocalDate date
) {
}

