package dev.chetaningulkar.capacity.api.dto;

import dev.chetaningulkar.capacity.model.RiskLevel;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateRiskRequest(
        @NotBlank(message = "Risk description is required")
        @Size(max = 1000, message = "Risk description must be 1000 characters or fewer")
        String description,

        @NotNull(message = "Impact is required")
        RiskLevel impact,

        @NotNull(message = "Probability is required")
        RiskLevel probability,

        @Size(max = 1000, message = "Mitigation must be 1000 characters or fewer")
        String mitigation
) {
}

