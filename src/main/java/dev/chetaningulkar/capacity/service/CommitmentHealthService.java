package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.CommitmentHealth;
import dev.chetaningulkar.capacity.model.CommitmentLevel;
import dev.chetaningulkar.capacity.model.Sprint;
import dev.chetaningulkar.capacity.model.SprintCapacity;
import dev.chetaningulkar.capacity.model.StorySummary;
import dev.chetaningulkar.capacity.model.TeamSettings;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Compares what a sprint committed to with the capacity behind it.
 *
 * Both numbers already existed and both were already derived — committed points from the
 * stories, capacity from the formula — but nothing put them side by side, so a team could
 * commit to twice its capacity and find out at review. Answering it here, on read, means
 * the warning can never disagree with the two figures it is drawn from.
 */
@Service
public class CommitmentHealthService {

    /**
     * Thresholds, as a share of capacity.
     *
     * Deliberately below 100%: a sprint planned to exactly its capacity has no room for
     * the interruption that always arrives, so "exactly full" is already a risk rather
     * than a success.
     */
    static final double AT_RISK_THRESHOLD = 0.85;
    static final double OVERCOMMITTED_THRESHOLD = 1.0;

    private final CapacityPlanningService capacityService;
    private final StoryService storyService;
    private final TeamSettingsService teamSettingsService;

    public CommitmentHealthService(CapacityPlanningService capacityService,
                                   StoryService storyService,
                                   TeamSettingsService teamSettingsService) {
        this.capacityService = capacityService;
        this.storyService = storyService;
        this.teamSettingsService = teamSettingsService;
    }

    @Transactional(readOnly = true)
    public CommitmentHealth evaluate(long sprintId) {
        Sprint sprint = capacityService.requireSprint(sprintId);
        SprintCapacity capacity = capacityService.calculateSprintCapacity(sprintId);
        StorySummary summary = storyService.summarise(sprintId);
        TeamSettings settings = teamSettingsService.get(sprint.teamId());

        double capacityPoints = Rounding.to2dp(capacity.totalEffectiveHours() / settings.hoursPerPoint());
        double committed = summary.committedPoints();

        if (capacityPoints <= 0 || committed <= 0) {
            return new CommitmentHealth(sprintId, committed, capacityPoints, 0, CommitmentLevel.UNKNOWN,
                    committed <= 0
                            ? "No stories committed yet."
                            : "No capacity recorded for this sprint, so the commitment cannot be judged.");
        }

        double ratio = committed / capacityPoints;
        double utilisation = Rounding.to2dp(ratio * 100);

        if (ratio > OVERCOMMITTED_THRESHOLD) {
            double excess = Rounding.to2dp(committed - capacityPoints);
            return new CommitmentHealth(sprintId, committed, capacityPoints, utilisation,
                    CommitmentLevel.OVERCOMMITTED,
                    "Committed to %s points against %s points of capacity — %s points over. Move %s points out, or find more capacity."
                            .formatted(committed, capacityPoints, excess, excess));
        }
        if (ratio >= AT_RISK_THRESHOLD) {
            return new CommitmentHealth(sprintId, committed, capacityPoints, utilisation,
                    CommitmentLevel.AT_RISK,
                    "Committed to %s%% of capacity. There is little room for anything unplanned."
                            .formatted(utilisation));
        }
        return new CommitmentHealth(sprintId, committed, capacityPoints, utilisation, CommitmentLevel.OK,
                "Committed to %s of %s points of capacity.".formatted(committed, capacityPoints));
    }
}
