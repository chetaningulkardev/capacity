package dev.chetaningulkar.capacity.persistence.entity;

import dev.chetaningulkar.capacity.model.UserRole;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.util.HashSet;
import java.util.Set;

/**
 * A user account.
 *
 * The bcrypt hash is the only form the password is ever stored or read in; nothing above
 * the persistence layer is given a getter that could leak it into a response body.
 */
@Entity
@Table(name = "users")
public class UserEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /**
     * The tenant this row belongs to (story 7.10).
     *
     * Not nullable, and eagerly fetched because every access check reads it: a lazy proxy
     * here would mean the boundary depends on an open session, and failing to load it
     * would fail open.
     */
    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "workspace_id", nullable = false)
    private WorkspaceEntity workspace;

    @Column(nullable = false, length = 64, unique = true)
    private String username;

    @Column(name = "password_hash", nullable = false, length = 255)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private UserRole role;

    @Column(nullable = false)
    private boolean enabled = true;

    /**
     * Unrestricted access to every team.
     *
     * Defaults to true so the migration that introduced scoping could not lock existing
     * users out of their own installation; scoping is opt-in per user.
     */
    @Column(name = "all_teams", nullable = false)
    private boolean allTeams = true;

    /** The teams a restricted user may reach. Ignored entirely when allTeams is set. */
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "user_teams", joinColumns = @JoinColumn(name = "user_id"))
    @Column(name = "team_id", nullable = false)
    private Set<Long> teamIds = new HashSet<>();

    public WorkspaceEntity getWorkspace() {
        return workspace;
    }

    public void setWorkspace(WorkspaceEntity workspace) {
        this.workspace = workspace;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public UserRole getRole() {
        return role;
    }

    public void setRole(UserRole role) {
        this.role = role;
    }

    public boolean isAllTeams() {
        return allTeams;
    }

    public void setAllTeams(boolean allTeams) {
        this.allTeams = allTeams;
    }

    public Set<Long> getTeamIds() {
        return teamIds;
    }

    public void setTeamIds(Set<Long> teamIds) {
        this.teamIds = teamIds == null ? new HashSet<>() : new HashSet<>(teamIds);
    }

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }
}
