package dev.chetaningulkar.capacity.api.dto;

import dev.chetaningulkar.capacity.model.UserRole;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.Set;

/**
 * @param allTeams unrestricted access to every team; defaults to true so existing callers
 *                 keep the behaviour they had before scoping existed
 * @param teamIds  the teams a restricted user may reach; ignored when allTeams is set
 */
public record CreateUserRequest(
        @NotBlank @Size(max = 64) String username,
        @NotBlank @Size(min = 10, max = 128) String password,
        UserRole role,
        Boolean allTeams,
        Set<Long> teamIds
) {
}
