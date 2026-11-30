package dev.chetaningulkar.capacity.api.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

public record ReservedHoursRequest(
        @NotNull Long memberId,
        @DecimalMin("0.0") double hours
) {
}
