package dev.chetaningulkar.capacity.persistence.entity;

import dev.chetaningulkar.capacity.model.Confidence;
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

/** One row of the commitment report a team presents at sprint planning. */
@Entity
@Table(name = "sprint_commitments")
public class SprintCommitmentEntity extends AuditableEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sprint_id", nullable = false)
    private SprintEntity sprint;

    @Column(name = "team_name", nullable = false)
    private String teamName;

    @Column(length = 1000)
    private String scope;

    @Column(name = "committed_points", nullable = false)
    private double committedPoints;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Confidence confidence;

    @Column(name = "remarks_jira", length = 64)
    private String remarksJira;

    @Column(name = "capacity_hours", nullable = false)
    private double capacityHours;

    @Column(length = 500)
    private String overspill;

    @Column(name = "todo_support", length = 1000)
    private String todoSupport;

    @Column(name = "position", nullable = false)
    private int position;

    /**
     * Guards against a lost update.
     *
     * Hibernate checks and increments this on every write, so a second planner saving a
     * stale copy is rejected with a conflict rather than silently overwriting the first.
     */
    @Version
    @Column(nullable = false)
    private long version;

    public long getVersion() {
        return version;
    }

    public void setVersion(long version) {
        this.version = version;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public SprintEntity getSprint() {
        return sprint;
    }

    public void setSprint(SprintEntity sprint) {
        this.sprint = sprint;
    }

    public String getTeamName() {
        return teamName;
    }

    public void setTeamName(String teamName) {
        this.teamName = teamName;
    }

    public String getScope() {
        return scope;
    }

    public void setScope(String scope) {
        this.scope = scope;
    }

    public double getCommittedPoints() {
        return committedPoints;
    }

    public void setCommittedPoints(double committedPoints) {
        this.committedPoints = committedPoints;
    }

    public Confidence getConfidence() {
        return confidence;
    }

    public void setConfidence(Confidence confidence) {
        this.confidence = confidence;
    }

    public String getRemarksJira() {
        return remarksJira;
    }

    public void setRemarksJira(String remarksJira) {
        this.remarksJira = remarksJira;
    }

    public double getCapacityHours() {
        return capacityHours;
    }

    public void setCapacityHours(double capacityHours) {
        this.capacityHours = capacityHours;
    }

    public String getOverspill() {
        return overspill;
    }

    public void setOverspill(String overspill) {
        this.overspill = overspill;
    }

    public String getTodoSupport() {
        return todoSupport;
    }

    public void setTodoSupport(String todoSupport) {
        this.todoSupport = todoSupport;
    }

    public int getPosition() {
        return position;
    }

    public void setPosition(int position) {
        this.position = position;
    }
}
