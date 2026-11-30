package dev.chetaningulkar.capacity.api.dto;

import dev.chetaningulkar.capacity.model.UserRole;

import java.util.Set;

/** Every field is optional: only what is sent is changed. */
public record UpdateUserRequest(UserRole role, Boolean enabled, Boolean allTeams, Set<Long> teamIds) {
}
