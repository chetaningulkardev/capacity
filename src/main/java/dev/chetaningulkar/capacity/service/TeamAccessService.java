package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.persistence.entity.UserEntity;
import dev.chetaningulkar.capacity.persistence.repository.TeamRepository;
import dev.chetaningulkar.capacity.persistence.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Set;

import static org.springframework.http.HttpStatus.FORBIDDEN;

/**
 * Decides which teams the current user may reach.
 *
 * Roles said what a person may *do*; nothing said what they may do it *to*. Any planner
 * could rename another department's team, delete its sprints or read its capacity — fine
 * for one team in one room, and wrong the moment a second team exists.
 *
 * Access is resolved from the database on each check rather than from the token, so
 * removing somebody from a team takes effect immediately instead of whenever their token
 * happens to expire.
 *
 * A user marked {@code allTeams} is unrestricted. That is the administrator case, and it
 * is the value every account carried before scoping existed, which is what stopped the
 * migration locking people out of their own installation.
 */
@Service
public class TeamAccessService {

    private final UserRepository userRepository;
    private final TeamRepository teamRepository;

    public TeamAccessService(UserRepository userRepository, TeamRepository teamRepository) {
        this.userRepository = userRepository;
        this.teamRepository = teamRepository;
    }

    /**
     * Whether the current user may reach this team.
     *
     * An unauthenticated caller is unrestricted on purpose: the seeder and the demo data
     * loader both run outside a request, and refusing them would break startup rather
     * than protect anything — nothing reaches this code without passing the security
     * filter chain first.
     */
    @Transactional(readOnly = true)
    public boolean canAccess(long teamId) {
        UserEntity user = currentUser();
        if (user == null) {
            return true;
        }
        // The workspace boundary is checked first and is *not* overridable by allTeams.
        //
        // That ordering is the whole of story 7.10. `allTeams` means "every team in my
        // workspace", not "every team"; collapsing the two would make any workspace
        // administrator an administrator of the entire installation, which is precisely
        // the cross-tenant leak this exists to prevent.
        if (!inCurrentWorkspace(teamId, user)) {
            return false;
        }
        return user.isAllTeams() || user.getTeamIds().contains(teamId);
    }

    /**
     * The workspace of the signed-in user, or null when there is no user.
     *
     * Null means the caller is the seeder or a startup task, which runs outside a request
     * and is unrestricted. Nothing reaches this code without passing the security filter
     * chain, so an unauthenticated *request* cannot get here.
     */
    @Transactional(readOnly = true)
    public Long currentWorkspaceId() {
        UserEntity user = currentUser();
        return user == null ? null : user.getWorkspace().getId();
    }

    private boolean inCurrentWorkspace(long teamId, UserEntity user) {
        // Read from the team rather than trusting a cached set: a team moved between
        // workspaces must take effect on the next request, not the next sign-in.
        return teamRepository.findById(teamId)
                .map(team -> team.getWorkspace().getId().equals(user.getWorkspace().getId()))
                // A team that does not exist is *not* a workspace violation. Answering
                // false here would turn every 404 into a 403, undoing the distinction
                // story 5.4 established deliberately: absence and permission are different
                // answers, and a caller debugging a stale id deserves to be told which.
                // Nothing leaks — there is no row to leak — and the caller's own existence
                // check produces the 404.
                .orElse(true);
    }

    /** Throws rather than returning, so a caller cannot forget to check the result. */
    @Transactional(readOnly = true)
    public void requireAccess(long teamId) {
        if (!canAccess(teamId)) {
            // 403 rather than 404: the team exists and the answer is about permission.
            // Hiding that would only be worth it if team ids were themselves a secret.
            throw new ResponseStatusException(FORBIDDEN,
                    "You do not have access to this team.");
        }
    }

    /**
     * The teams the current user may reach, or null when they are unrestricted.
     *
     * Null rather than "every id" so a caller can skip filtering altogether instead of
     * building a list of the whole table on every request.
     */
    @Transactional(readOnly = true)
    public Set<Long> accessibleTeamIds() {
        UserEntity user = currentUser();
        if (user == null || user.isAllTeams()) {
            return null;
        }
        return Set.copyOf(user.getTeamIds());
    }

    private UserEntity currentUser() {
        String username = AuditService.currentUsername();
        if (username == null || "system".equals(username) || "anonymousUser".equals(username)) {
            return null;
        }
        return userRepository.findByUsernameIgnoreCase(username).orElse(null);
    }
}
