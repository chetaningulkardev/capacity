package dev.chetaningulkar.capacity.api.dto;

import java.util.List;

/**
 * Identity of the currently authenticated user.
 *
 * Lets the frontend tailor navigation and controls to the user's actual permissions
 * instead of inferring them from the username.
 */
public record CurrentUserResponse(
        String username,
        List<String> roles,
        boolean canWrite
) {
}

