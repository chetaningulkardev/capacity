package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.api.dto.JiraImportResult;
import dev.chetaningulkar.capacity.api.dto.JiraIssueResponse;
import dev.chetaningulkar.capacity.api.dto.StoryRequest;
import dev.chetaningulkar.capacity.model.Story;
import dev.chetaningulkar.capacity.model.StoryStatus;
import dev.chetaningulkar.capacity.model.StoryType;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import static org.springframework.http.HttpStatus.BAD_REQUEST;

/**
 * Turns Jira issues into sprint stories.
 *
 * The connector could previously only prove it was reachable and read one issue at a
 * time, which meant every planner still retyped the backlog by hand — the double data
 * entry this tool exists to remove.
 *
 * The reverse direction — pushing the team's estimate back onto the issue — is available
 * once a deployment names the custom field holding story points. It stays off by default
 * because that field id differs per Jira instance, and a guess would write into whatever
 * unrelated field shares it, corrupting the team's tracker rather than this
 * application's data.
 */
@Service
public class JiraImportService {

    private static final Logger log = LoggerFactory.getLogger(JiraImportService.class);

    /** The issue key is kept in the title so a story can always be traced back. */
    private static final String KEY_SEPARATOR = " — ";

    private final JiraIntegrationService jiraService;
    private final StoryService storyService;
    private final AuditService auditService;

    public JiraImportService(JiraIntegrationService jiraService, StoryService storyService,
                             AuditService auditService) {
        this.jiraService = jiraService;
        this.storyService = storyService;
        this.auditService = auditService;
    }

    public JiraImportResult importIssues(Long sprintId, List<String> issueKeys,
                                         Double storyPoints, Integer complexity) {
        if (issueKeys == null || issueKeys.isEmpty()) {
            throw new ResponseStatusException(BAD_REQUEST, "At least one issue key is required");
        }
        double points = storyPoints == null || storyPoints < 0.5 ? 1.0 : storyPoints;
        int complexityValue = complexity == null ? 3 : Math.min(Math.max(complexity, 1), 5);

        // Read once: re-importing a backlog must not create a second copy of every story.
        List<String> existingKeys = storyService.listStories(sprintId).stream()
                .map(story -> jiraKeyOf(story.title()))
                .filter(key -> key != null)
                .toList();

        List<Story> imported = new ArrayList<>();
        List<String> skipped = new ArrayList<>();
        List<String> failed = new ArrayList<>();

        for (String rawKey : issueKeys) {
            String key = rawKey == null ? "" : rawKey.trim().toUpperCase(Locale.ROOT);
            if (key.isEmpty()) {
                continue;
            }
            if (existingKeys.contains(key)) {
                skipped.add(key);
                continue;
            }
            try {
                JiraIssueResponse issue = jiraService.getIssue(key);
                imported.add(storyService.addStory(sprintId, new StoryRequest(
                        titleFor(issue),
                        StoryType.STORY,
                        null,
                        points,
                        complexityValue,
                        statusFor(issue),
                        "Imported from Jira issue " + key,
                        null
                )));
            } catch (ResponseStatusException ex) {
                // One unreachable issue must not discard the ones that imported cleanly.
                log.warn("Could not import Jira issue {}: {}", key, ex.getReason());
                failed.add(key + ": " + (ex.getReason() == null ? "import failed" : ex.getReason()));
            }
        }

        auditService.record("JIRA_IMPORTED", "Sprint", sprintId,
                "imported=" + imported.size() + " skipped=" + skipped.size() + " failed=" + failed.size());
        return new JiraImportResult(imported, skipped, failed);
    }

    /**
     * Pushes the sprint's estimates back onto the issues they came from.
     *
     * Only stories that were imported are touched: a story typed in by hand has no issue
     * to update, and inventing a key from its title would write onto somebody else's work.
     */
    public JiraImportResult exportPoints(Long sprintId) {
        List<Story> updated = new ArrayList<>();
        List<String> skipped = new ArrayList<>();
        List<String> failed = new ArrayList<>();

        for (Story story : storyService.listStories(sprintId)) {
            String key = jiraKeyOf(story.title());
            if (key == null) {
                skipped.add(story.title());
                continue;
            }
            try {
                jiraService.updateIssuePoints(key, story.storyPoints());
                updated.add(story);
            } catch (ResponseStatusException ex) {
                log.warn("Could not push points for {}: {}", key, ex.getReason());
                failed.add(key + ": " + (ex.getReason() == null ? "update failed" : ex.getReason()));
            }
        }

        auditService.record("JIRA_EXPORTED", "Sprint", sprintId,
                "updated=" + updated.size() + " skipped=" + skipped.size() + " failed=" + failed.size());
        return new JiraImportResult(updated, skipped, failed);
    }

    private String titleFor(JiraIssueResponse issue) {
        String summary = issue.summary() == null || issue.summary().isBlank()
                ? "Untitled Jira issue"
                : issue.summary();
        return issue.key() + KEY_SEPARATOR + summary;
    }

    /**
     * Maps Jira's own status name onto this application's three states.
     *
     * Jira workflows are per-project and unbounded, so anything unrecognised lands in
     * TODO rather than being reported as done on a guess.
     */
    private StoryStatus statusFor(JiraIssueResponse issue) {
        String status = issue.status() == null ? "" : issue.status().toLowerCase(Locale.ROOT);
        if (status.contains("done") || status.contains("closed") || status.contains("resolved")) {
            return StoryStatus.DONE;
        }
        if (status.contains("progress") || status.contains("review") || status.contains("testing")) {
            return StoryStatus.IN_PROGRESS;
        }
        return StoryStatus.TODO;
    }

    /** Recovers the issue key an imported story was titled with, or null if it was not imported. */
    private String jiraKeyOf(String title) {
        if (title == null || !title.contains(KEY_SEPARATOR)) {
            return null;
        }
        String candidate = title.substring(0, title.indexOf(KEY_SEPARATOR)).trim();
        return candidate.matches("[A-Z][A-Z0-9_]*-\\d+") ? candidate : null;
    }
}
