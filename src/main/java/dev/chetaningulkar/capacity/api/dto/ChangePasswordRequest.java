package dev.chetaningulkar.capacity.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * {@code currentPassword} is required when a user changes their own password and ignored
 * when a planner resets somebody else's.
 */
public record ChangePasswordRequest(
        String currentPassword,
        @NotBlank @Size(min = 10, max = 128) String newPassword
) {
}
