package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.CommitmentHealth;
import dev.chetaningulkar.capacity.model.CommitmentLevel;
import dev.chetaningulkar.capacity.model.Sprint;
import dev.chetaningulkar.capacity.model.WebhookEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Announces a sprint tipping into over-commitment (stories 7.5 and 7.9).
 *
 * Fires on the **transition** only. The obvious implementation — notify whenever the
 * sprint is over-committed after a write — posts once per story added, so a planner who
 * enters ten stories floods the channel with ten identical warnings and the channel is
 * muted by lunchtime. A muted channel is worse than none: it looks like coverage.
 *
 * So the health is measured before and after each write, and a message is sent only when
 * the sprint crossed from acceptable into over-committed. Going the other way is silent —
 * nobody needs interrupting to be told a problem went away.
 */
@Service
public class CommitmentAlertService {

    private static final Logger log = LoggerFactory.getLogger(CommitmentAlertService.class);

    private final CommitmentHealthService commitmentHealthService;
    private final WebhookService webhookService;
    private final PlanningDataService dataService;

    public CommitmentAlertService(CommitmentHealthService commitmentHealthService,
                                  WebhookService webhookService,
                                  PlanningDataService dataService) {
        this.commitmentHealthService = commitmentHealthService;
        this.webhookService = webhookService;
        this.dataService = dataService;
    }

    /** The health before a write, for comparison afterwards. Never throws. */
    public CommitmentLevel currentLevel(long sprintId) {
        try {
            return commitmentHealthService.evaluate(sprintId).level();
        } catch (RuntimeException e) {
            // A sprint with no team settings, or one being deleted. Measuring health is
            // not the caller's purpose and must not fail their write.
            return CommitmentLevel.UNKNOWN;
        }
    }

    /** Sends a notification if, and only if, this write pushed the sprint over. */
    public void announceIfNewlyOvercommitted(long sprintId, CommitmentLevel before) {
        if (before == CommitmentLevel.OVERCOMMITTED) {
            return;
        }
        try {
            CommitmentHealth after = commitmentHealthService.evaluate(sprintId);
            if (after.level() != CommitmentLevel.OVERCOMMITTED) {
                return;
            }
            Sprint sprint = dataService.getSprint(sprintId);
            webhookService.notify(sprint.teamId(), WebhookEvent.OVER_COMMITMENT,
                    sprint.name() + ": " + after.message());
        } catch (RuntimeException e) {
            log.debug("Could not evaluate commitment health for sprint {}", sprintId, e);
        }
    }
}
