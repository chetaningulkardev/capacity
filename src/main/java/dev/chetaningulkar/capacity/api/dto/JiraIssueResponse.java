package dev.chetaningulkar.capacity.api.dto;

public record JiraIssueResponse(
        String key,
        String summary,
        String status,
        String assignee
) {
}

