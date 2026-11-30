package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.AppUser;
import dev.chetaningulkar.capacity.model.UserRole;
import dev.chetaningulkar.capacity.persistence.entity.UserEntity;
import dev.chetaningulkar.capacity.persistence.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Set;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/**
 * Owns user accounts.
 *
 * Until now the application had exactly two accounts hardcoded in configuration, so
 * onboarding a third person meant a redeploy and every write in the audit trail was
 * attributed to a shared login.
 */
@Service
public class UserAccountService {

    /** Long enough to resist guessing, short enough that nobody works around it. */
    static final int MIN_PASSWORD_LENGTH = 10;

    private final UserRepository repository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;
    private final TeamAccessService teamAccessService;
    private final WorkspaceService workspaceService;

    public UserAccountService(UserRepository repository, PasswordEncoder passwordEncoder,
                              AuditService auditService, TeamAccessService teamAccessService,
                              WorkspaceService workspaceService) {
        this.teamAccessService = teamAccessService;
        this.workspaceService = workspaceService;
        this.repository = repository;
        this.passwordEncoder = passwordEncoder;
        this.auditService = auditService;
    }

    /**
     * The accounts in the caller's workspace.
     *
     * Filtered here rather than in the repository because the seeder and startup tasks
     * call this with no signed-in user and must still see everything. A null workspace
     * means "not a request", not "no restriction applies to requests".
     */
    @Transactional(readOnly = true)
    public List<AppUser> list() {
        Long workspaceId = teamAccessService.currentWorkspaceId();
        return repository.findAllByOrderByUsernameAsc().stream()
                .filter(user -> workspaceId == null
                        || user.getWorkspace().getId().equals(workspaceId))
                .map(UserAccountService::toModel)
                .toList();
    }

    @Transactional
    public AppUser create(String username, String rawPassword, UserRole role) {
        Set<Long> accessible = teamAccessService.accessibleTeamIds();
        return create(username, rawPassword, role, accessible == null, accessible);
    }

    @Transactional
    public AppUser create(String username, String rawPassword, UserRole role,
                          Boolean allTeams, Set<Long> teamIds) {
        String normalized = normalizeUsername(username);
        validatePassword(rawPassword);
        if (repository.existsByUsernameIgnoreCase(normalized)) {
            throw new ResponseStatusException(CONFLICT, "A user named '" + normalized + "' already exists");
        }
        UserEntity entity = new UserEntity();
        entity.setWorkspace(workspaceService.currentWorkspace());
        entity.setUsername(normalized);
        entity.setPasswordHash(passwordEncoder.encode(rawPassword));
        entity.setRole(role == null ? UserRole.VIEWER : role);
        entity.setEnabled(true);
        Set<Long> accessible = teamAccessService.accessibleTeamIds();
        boolean unrestricted = allTeams == null ? accessible == null : allTeams;
        if (unrestricted && accessible != null) {
            throw new ResponseStatusException(FORBIDDEN,
                    "You cannot grant access beyond your own team scope.");
        }
        Set<Long> requestedTeams = teamIds == null && !unrestricted ? accessible : teamIds;
        applyScope(entity, unrestricted, requestedTeams);
        AppUser saved = toModel(repository.save(entity));
        auditService.record("USER_CREATED", "User", saved.id(), "username=" + saved.username() + " role=" + saved.role());
        return saved;
    }

    @Transactional
    public AppUser update(long id, UserRole role, Boolean enabled) {
        return update(id, role, enabled, null, null);
    }

    @Transactional
    public AppUser update(long id, UserRole role, Boolean enabled, Boolean allTeams, Set<Long> teamIds) {
        UserEntity entity = require(id);
        if (role != null && role != entity.getRole()) {
            requireAnotherPlannerRemains(entity, role, entity.isEnabled());
            entity.setRole(role);
        }
        if (enabled != null && enabled != entity.isEnabled()) {
            requireAnotherPlannerRemains(entity, entity.getRole(), enabled);
            entity.setEnabled(enabled);
        }
        if (allTeams != null || teamIds != null) {
            applyScope(entity, allTeams == null ? entity.isAllTeams() : allTeams,
                    teamIds == null ? entity.getTeamIds() : teamIds);
        }
        AppUser saved = toModel(repository.save(entity));
        auditService.record("USER_UPDATED", "User", saved.id(),
                "username=" + saved.username() + " role=" + saved.role() + " enabled=" + saved.enabled()
                        + " allTeams=" + saved.allTeams() + " teams=" + saved.teamIds());
        return saved;
    }

    /**
     * Changes a password.
     *
     * A user changing their own password must prove they know the current one; a planner
     * resetting somebody else's does not, because that is the whole point of a reset.
     */
    @Transactional
    public void changePassword(long id, String currentPassword, String newPassword, boolean requireCurrent) {
        UserEntity entity = require(id);
        if (requireCurrent && (currentPassword == null
                || !passwordEncoder.matches(currentPassword, entity.getPasswordHash()))) {
            throw new ResponseStatusException(BAD_REQUEST, "Current password is incorrect");
        }
        validatePassword(newPassword);
        entity.setPasswordHash(passwordEncoder.encode(newPassword));
        repository.save(entity);
        auditService.record("USER_PASSWORD_CHANGED", "User", entity.getId(), "username=" + entity.getUsername());
    }

    @Transactional
    public void delete(long id) {
        UserEntity entity = require(id);
        requireAnotherPlannerRemains(entity, null, false);
        repository.delete(entity);
        auditService.record("USER_DELETED", "User", id, "username=" + entity.getUsername());
    }

    @Transactional(readOnly = true)
    public AppUser findByUsername(String username) {
        return repository.findByUsernameIgnoreCase(normalizeUsername(username))
                .map(UserAccountService::toModel)
                .orElse(null);
    }

    /**
     * Refuses the change that would lock everyone out.
     *
     * Demoting, disabling or deleting the last enabled planner leaves an application
     * nobody can administer, which is only recoverable by editing the database by hand.
     */
    private void requireAnotherPlannerRemains(UserEntity subject, UserRole newRole, boolean newEnabled) {
        boolean wasActivePlanner = subject.getRole() == UserRole.PLANNER && subject.isEnabled();
        boolean staysActivePlanner = newRole == UserRole.PLANNER && newEnabled;
        if (!wasActivePlanner || staysActivePlanner) {
            return;
        }
        Long workspaceId = teamAccessService.currentWorkspaceId();
        long remaining = repository.findAll().stream()
                .filter(user -> !user.getId().equals(subject.getId()))
                .filter(user -> workspaceId == null || user.getWorkspace().getId().equals(workspaceId))
                .filter(user -> user.getRole() == UserRole.PLANNER && user.isEnabled())
                .count();
        if (remaining == 0) {
            throw new ResponseStatusException(CONFLICT,
                    "This is the last enabled planner. Promote another user before changing this one.");
        }
    }

    /**
     * Applies a user's team scope.
     *
     * A restricted user with no teams can see nothing at all, which is never what anyone
     * means — it is the shape a half-finished form produces, so it is refused rather than
     * saved as an account that appears broken.
     */
    private void applyScope(UserEntity entity, boolean allTeams, Set<Long> teamIds) {
        Set<Long> teams = teamIds == null ? Set.of() : teamIds;
        if (!allTeams && teams.isEmpty()) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "A user restricted to specific teams needs at least one team.");
        }
        if (!allTeams) {
            teams.forEach(teamAccessService::requireAccess);
        }
        Set<Long> accessible = teamAccessService.accessibleTeamIds();
        if (allTeams && accessible != null) {
            throw new ResponseStatusException(FORBIDDEN,
                    "You cannot grant access beyond your own team scope.");
        }
        entity.setAllTeams(allTeams);
        entity.setTeamIds(allTeams ? Set.of() : teams);
    }

    private UserEntity require(long id) {
        UserEntity user = repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "User not found: " + id));
        Long workspaceId = teamAccessService.currentWorkspaceId();
        if (workspaceId != null && !user.getWorkspace().getId().equals(workspaceId)) {
            throw new ResponseStatusException(NOT_FOUND, "User not found: " + id);
        }
        return user;
    }

    private String normalizeUsername(String username) {
        if (username == null || username.isBlank()) {
            throw new ResponseStatusException(BAD_REQUEST, "Username is required");
        }
        String trimmed = username.trim();
        if (trimmed.length() > 64) {
            throw new ResponseStatusException(BAD_REQUEST, "Username must be 64 characters or fewer");
        }
        return trimmed;
    }

    private void validatePassword(String rawPassword) {
        if (rawPassword == null || rawPassword.length() < MIN_PASSWORD_LENGTH) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "Password must be at least " + MIN_PASSWORD_LENGTH + " characters");
        }
    }

    private static AppUser toModel(UserEntity entity) {
        return new AppUser(entity.getId(), entity.getUsername(), entity.getRole(), entity.isEnabled(),
                entity.isAllTeams(), Set.copyOf(entity.getTeamIds()));
    }
}
