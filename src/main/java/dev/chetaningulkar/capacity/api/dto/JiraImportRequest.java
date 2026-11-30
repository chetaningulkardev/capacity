package dev.chetaningulkar.capacity.api.dto;

import jakarta.validation.constraints.NotEmpty;

import java.util.List;

/**
 * Imports Jira issues into a sprint as stories.
 *
 * @param issueKeys    the issues to import, e.g. {@code ["DEMO-12", "DEMO-14"]}
 * @param storyPoints  points to give each imported story; Jira exposes points under an
 *                     instance-specific custom field, so the team states the estimate
 *                     rather than the server guessing at a field id that may not exist
 * @param complexity   1–5, applied to every imported story
 */
public record JiraImportRequest(
        @NotEmpty List<String> issueKeys,
        Double storyPoints,
        Integer complexity
) {
}
