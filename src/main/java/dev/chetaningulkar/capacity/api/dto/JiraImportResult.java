package dev.chetaningulkar.capacity.api.dto;

import dev.chetaningulkar.capacity.model.Story;

import java.util.List;

/**
 * The outcome of an import.
 *
 * Skipped and failed issues are reported rather than thrown, because one unreachable
 * issue must not discard the ones that imported cleanly.
 *
 * @param imported stories created by this import
 * @param skipped  issues already present in the sprint, keyed by issue key
 * @param failed   issues Jira could not return, with the reason
 */
public record JiraImportResult(
        List<Story> imported,
        List<String> skipped,
        List<String> failed
) {
}
