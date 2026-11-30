package dev.chetaningulkar.capacity.model;

import java.util.Set;

/**
 * A user account. The password hash never leaves the persistence layer.
 *
 * @param allTeams unrestricted access to every team; when false, {@code teamIds} is the
 *                 complete list of teams this user may reach
 */
public record AppUser(
        long id,
        String username,
        UserRole role,
        boolean enabled,
        boolean allTeams,
        Set<Long> teamIds
) {
    /** An unrestricted user, which is what every account was before scoping existed. */
    public AppUser(long id, String username, UserRole role, boolean enabled) {
        this(id, username, role, enabled, true, Set.of());
    }
}
