package dev.chetaningulkar.capacity.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

/**
 * A team's planning defaults.
 *
 * The primary key is the team id: a team has exactly one row or none, so there is no way
 * for two conflicting sets of defaults to exist for the same team.
 */
@Entity
@Table(name = "team_settings")
public class TeamSettingsEntity extends AuditableEntity {

    /**
     * Derived from the association by {@link MapsId} rather than assigned separately, so
     * the identifier and the foreign key can never disagree.
     */
    @Id
    @Column(name = "team_id")
    private Long teamId;

    @MapsId
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "team_id")
    private TeamEntity team;

    @Column(nullable = false)
    private double focusFactor;

    @Column(nullable = false)
    private double hoursPerDay;

    @Column(nullable = false)
    private int workingDays;

    @Column(nullable = false)
    private double hoursPerPoint;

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

    public Long getTeamId() {
        return teamId;
    }

    public void setTeamId(Long teamId) {
        this.teamId = teamId;
    }

    public TeamEntity getTeam() {
        return team;
    }

    public void setTeam(TeamEntity team) {
        this.team = team;
    }

    public double getFocusFactor() {
        return focusFactor;
    }

    public void setFocusFactor(double focusFactor) {
        this.focusFactor = focusFactor;
    }

    public double getHoursPerDay() {
        return hoursPerDay;
    }

    public void setHoursPerDay(double hoursPerDay) {
        this.hoursPerDay = hoursPerDay;
    }

    public int getWorkingDays() {
        return workingDays;
    }

    public void setWorkingDays(int workingDays) {
        this.workingDays = workingDays;
    }

    public double getHoursPerPoint() {
        return hoursPerPoint;
    }

    public void setHoursPerPoint(double hoursPerPoint) {
        this.hoursPerPoint = hoursPerPoint;
    }
}
