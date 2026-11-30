package dev.chetaningulkar.capacity.api.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record DailyOverrideRequest(
        @NotNull Long memberId,
        @NotNull LocalDate date,
        @DecimalMin("0.0") double hours
) {
}
