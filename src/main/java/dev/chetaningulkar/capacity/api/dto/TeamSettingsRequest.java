package dev.chetaningulkar.capacity.api.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;

public record TeamSettingsRequest(
        @DecimalMin(value = "0.0", inclusive = false) @DecimalMax("1.0") double focusFactor,
        @DecimalMin(value = "0.0", inclusive = false) double hoursPerDay,
        @Min(1) int workingDays,
        @DecimalMin(value = "0.0", inclusive = false) double hoursPerPoint
) {
}
