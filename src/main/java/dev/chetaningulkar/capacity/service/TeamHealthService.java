package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.Sprint;
import dev.chetaningulkar.capacity.model.SprintStatus;
import dev.chetaningulkar.capacity.model.StoryStatus;
import dev.chetaningulkar.capacity.model.TeamHealth;
import dev.chetaningulkar.capacity.persistence.entity.StoryEntity;
import dev.chetaningulkar.capacity.persistence.repository.StoryRepository;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

/**
 * Story 7.8 — retrospective input that does not depend on anybody's memory.
 *
 * Three questions teams argue about every fortnight, answered from records the application
 * already keeps:
 *
 *   - **Planning accuracy** — did we commit to roughly what we delivered? Consistently
 *     under 100% is over-commitment; consistently over is sandbagging, which is the more
 *     comfortable failure and therefore the one that survives longer.
 *   - **Spillover** — how much committed work did not finish. The number a team feels but
 *     rarely counts.
 *   - **Churn** — how much was added *after* the sprint started. This is the figure that
 *     distinguishes a team that plans badly from a team whose plan is repeatedly overruled,
 *     and without it the first explanation is the one that sticks.
 *
 * Only closed sprints are analysed. An in-flight sprint has delivered part of its work by
 * definition, and including it drags every average down for no reason.
 */
@Service
public class TeamHealthService {

    private final PlanningDataService dataService;
    private final StoryRepository storyRepository;

    public TeamHealthService(PlanningDataService dataService, StoryRepository storyRepository) {
        this.dataService = dataService;
        this.storyRepository = storyRepository;
    }

    public TeamHealth analyse(long teamId) {
        List<TeamHealth.SprintHealth> sprints = new ArrayList<>();
        double totalCommitted = 0;
        double totalDelivered = 0;
        int totalStories = 0;
        int totalAddedLate = 0;

        for (Sprint sprint : dataService.getSprintsByTeam(teamId)) {
            if (sprint.status() != SprintStatus.CLOSED) {
                continue;
            }
            List<StoryEntity> stories = storyRepository.findBySprintIdOrderByIdAsc(sprint.id());
            if (stories.isEmpty()) {
                // A closed sprint with no stories says nothing about how the team plans,
                // and counting it as 0% accuracy would be a lie about a sprint that was
                // simply tracked somewhere else.
                continue;
            }

            double committed = stories.stream().mapToDouble(StoryEntity::getStoryPoints).sum();
            double delivered = stories.stream()
                    .filter(story -> story.getStatus() == StoryStatus.DONE)
                    .mapToDouble(StoryEntity::getStoryPoints)
                    .sum();
            int addedLate = (int) stories.stream()
                    .filter(story -> wasAddedAfterStart(story, sprint))
                    .count();

            sprints.add(new TeamHealth.SprintHealth(
                    sprint.id(),
                    sprint.name(),
                    Rounding.to2dp(committed),
                    Rounding.to2dp(delivered),
                    percentage(delivered, committed),
                    stories.size(),
                    addedLate));

            totalCommitted += committed;
            totalDelivered += delivered;
            totalStories += stories.size();
            totalAddedLate += addedLate;
        }

        return new TeamHealth(
                // Weighted by points rather than averaging the per-sprint percentages: a
                // three-point sprint at 33% should not drag the figure as hard as a
                // fifty-point one.
                percentage(totalDelivered, totalCommitted),
                percentage(totalCommitted - totalDelivered, totalCommitted),
                percentage(totalAddedLate, totalStories),
                sprints.size(),
                sprints);
    }

    /**
     * True when the story was created *during* the sprint — after it started, before it
     * ended.
     *
     * Both bounds matter, and the upper one is easy to miss. A story whose row was created
     * after the sprint had already finished was not added mid-flight; it was typed in
     * afterwards, by someone backfilling history or importing from another tool. Counting
     * those as churn reported **100%** against the seeded demo data, which is exactly the
     * kind of confidently wrong number that discredits a metrics page: the reader knows it
     * is nonsense, and then disbelieves the figures that were right.
     *
     * `createdAt` arrived with the audit columns in V8, so older rows have none. Those are
     * treated as planned, because inventing churn from missing data is worse than
     * under-reporting it.
     */
    private boolean wasAddedAfterStart(StoryEntity story, Sprint sprint) {
        Instant createdAt = story.getCreatedAt();
        if (createdAt == null) {
            return false;
        }
        LocalDate created = createdAt.atZone(ZoneOffset.UTC).toLocalDate();
        return created.isAfter(sprint.startDate()) && !created.isAfter(sprint.endDate());
    }

    private static double percentage(double part, double whole) {
        return whole <= 0 ? 0.0 : Rounding.to2dp(part / whole * 100.0);
    }
}
