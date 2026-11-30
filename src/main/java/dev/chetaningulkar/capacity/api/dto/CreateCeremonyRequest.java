package dev.chetaningulkar.capacity.api.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateCeremonyRequest(
        @NotBlank @Size(max = 255) String name,
        @DecimalMin("0.25") double hoursPerMember
) {
}

