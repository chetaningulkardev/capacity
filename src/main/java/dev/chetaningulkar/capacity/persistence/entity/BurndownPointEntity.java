package dev.chetaningulkar.capacity.persistence.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.time.LocalDate;

/** One observation of remaining work, one per sprint day. */
@Entity
@Table(name = "burndown_points")
public class BurndownPointEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sprint_id", nullable = false)
    private SprintEntity sprint;

    @Column(name = "point_date", nullable = false)
    private LocalDate pointDate;

    @Column(name = "remaining_points", nullable = false)
    private double remainingPoints;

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

    public LocalDate getPointDate() {
        return pointDate;
    }

    public void setPointDate(LocalDate pointDate) {
        this.pointDate = pointDate;
    }

    public double getRemainingPoints() {
        return remainingPoints;
    }

    public void setRemainingPoints(double remainingPoints) {
        this.remainingPoints = remainingPoints;
    }
}
