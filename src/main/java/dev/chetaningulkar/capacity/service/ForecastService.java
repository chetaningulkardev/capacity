package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.CompletionForecast;
import dev.chetaningulkar.capacity.model.Sprint;
import dev.chetaningulkar.capacity.model.StorySummary;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

import static org.springframework.http.HttpStatus.BAD_REQUEST;

/**
 * Story 7.3 — how long a backlog will take, with the uncertainty left in.
 *
 * The usual answer is backlog ÷ average velocity. That is one number derived from a mean,
 * and it is wrong in a specific and damaging way: it is roughly a 50% forecast presented as
 * a plan. Half the time the team is late, and nobody agreed to those odds.
 *
 * This samples the team's *own* past sprints, with replacement, many times over. Each trial
 * is one plausible future — a run of good sprints, a run of bad ones — and the spread of
 * outcomes is the answer. Sampling real history rather than fitting a distribution means no
 * assumption about the shape of the variation, which matters because sprint velocity is not
 * normally distributed: it has a floor at zero and a long tail from the sprint where
 * everything went wrong.
 *
 * Deliberately not a forecast of dates. Turning sprints into dates needs a sprint length
 * and a calendar of holidays per team, and quoting a date carries more authority than this
 * deserves.
 */
@Service
public class ForecastService {

    /** Enough that the percentiles are stable between runs, cheap enough to be synchronous. */
    static final int TRIALS = 10_000;

    /** Fewer than this and the sample says more about luck than about the team. */
    static final int MINIMUM_SPRINTS = 3;

    /** Stops a runaway trial when velocities are tiny relative to the backlog. */
    private static final int MAX_SPRINTS_PER_TRIAL = 500;

    private static final List<Integer> CONFIDENCE_LEVELS = List.of(50, 70, 85, 95);

    private final PlanningDataService dataService;
    private final StoryService storyService;

    public ForecastService(PlanningDataService dataService, StoryService storyService) {
        this.dataService = dataService;
        this.storyService = storyService;
    }

    public CompletionForecast forecast(long teamId, double backlogPoints) {
        if (backlogPoints <= 0) {
            throw new ResponseStatusException(BAD_REQUEST, "Backlog points must be greater than zero.");
        }

        List<Double> velocities = historicalVelocities(teamId);
        if (velocities.size() < MINIMUM_SPRINTS) {
            // Refused rather than answered from one or two sprints. A forecast with a
            // confidence interval printed on it is believed, and there is nothing here to
            // justify believing it yet.
            throw new ResponseStatusException(BAD_REQUEST,
                    "Need at least " + MINIMUM_SPRINTS + " completed sprints with delivered points to forecast. "
                            + "This team has " + velocities.size() + ".");
        }

        int[] outcomes = simulate(velocities, backlogPoints);

        List<CompletionForecast.ForecastPercentile> percentiles = CONFIDENCE_LEVELS.stream()
                .map(confidence -> new CompletionForecast.ForecastPercentile(
                        confidence, percentile(outcomes, confidence)))
                .toList();

        return new CompletionForecast(backlogPoints, velocities.size(), velocities, percentiles, TRIALS);
    }

    /**
     * Delivered points from closed sprints, most recent first.
     *
     * Only closed sprints: an in-flight sprint has delivered part of its work and would
     * enter the sample as an unusually bad one, dragging every forecast down. Zero-delivery
     * sprints are excluded as well — they are almost always a sprint that was cancelled or
     * never started rather than one the team truly failed.
     */
    private List<Double> historicalVelocities(long teamId) {
        List<Double> velocities = new ArrayList<>();
        for (Sprint sprint : dataService.getSprintsByTeam(teamId)) {
            if (!"CLOSED".equals(String.valueOf(sprint.status()))) {
                continue;
            }
            StorySummary summary = storyService.summarise(sprint.id());
            if (summary.deliveredPoints() > 0) {
                velocities.add(summary.deliveredPoints());
            }
        }
        return velocities;
    }

    private int[] simulate(List<Double> velocities, double backlogPoints) {
        // Seeded, so the same question asked twice gives the same answer. An unseeded
        // forecast that moves slightly on every refresh reads as noise and is not trusted.
        Random random = new Random(42);
        int[] outcomes = new int[TRIALS];

        for (int trial = 0; trial < TRIALS; trial++) {
            double remaining = backlogPoints;
            int sprints = 0;
            while (remaining > 0 && sprints < MAX_SPRINTS_PER_TRIAL) {
                // With replacement: a team can have two bad sprints in a row, and a
                // forecast that cannot represent that understates the risk.
                remaining -= velocities.get(random.nextInt(velocities.size()));
                sprints++;
            }
            outcomes[trial] = sprints;
        }
        return outcomes;
    }

    /** The sprint count that {@code confidence}% of trials finished within. */
    private int percentile(int[] outcomes, int confidence) {
        int[] sorted = outcomes.clone();
        java.util.Arrays.sort(sorted);
        int index = (int) Math.ceil(confidence / 100.0 * sorted.length) - 1;
        return sorted[Math.max(0, Math.min(index, sorted.length - 1))];
    }
}
