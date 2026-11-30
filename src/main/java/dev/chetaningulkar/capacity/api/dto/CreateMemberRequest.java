package dev.chetaningulkar.capacity.api.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateMemberRequest(
        @NotBlank @Size(max = 255) String name,
        @DecimalMin("0.0") @DecimalMax("1.0") double allocationPercent,
        @Size(max = 64) String role,
        @Size(max = 500) String skills
) {
}

