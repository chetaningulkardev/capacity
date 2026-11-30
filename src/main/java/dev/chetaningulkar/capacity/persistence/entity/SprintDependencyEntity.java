package dev.chetaningulkar.capacity.persistence.entity;

import dev.chetaningulkar.capacity.model.DependencyStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.LocalDate;

/** One team waiting on another (story 7.6). */
@Entity
@Table(name = "sprint_dependencies")
public class SprintDependencyEntity extends AuditableEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "blocked_team_id", nullable = false)
    private TeamEntity blockedTeam;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "blocking_team_id", nullable = false)
    private TeamEntity blockingTeam;

    /** Optional: a dependency often outlives the sprint it was raised in. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sprint_id")
    private SprintEntity sprint;

    @Column(nullable = false, length = 500)
    private String description;

    @Column(name = "needed_by")
    private LocalDate neededBy;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private DependencyStatus status = DependencyStatus.OPEN;

    @Version
    private long version;

    public Long getId() {
        return id;
    }

    public TeamEntity getBlockedTeam() {
        return blockedTeam;
    }

    public void setBlockedTeam(TeamEntity blockedTeam) {
        this.blockedTeam = blockedTeam;
    }

    public TeamEntity getBlockingTeam() {
        return blockingTeam;
    }

    public void setBlockingTeam(TeamEntity blockingTeam) {
        this.blockingTeam = blockingTeam;
    }

    public SprintEntity getSprint() {
        return sprint;
    }

    public void setSprint(SprintEntity sprint) {
        this.sprint = sprint;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public LocalDate getNeededBy() {
        return neededBy;
    }

    public void setNeededBy(LocalDate neededBy) {
        this.neededBy = neededBy;
    }

    public DependencyStatus getStatus() {
        return status;
    }

    public void setStatus(DependencyStatus status) {
        this.status = status;
    }

    public long getVersion() {
        return version;
    }
}
