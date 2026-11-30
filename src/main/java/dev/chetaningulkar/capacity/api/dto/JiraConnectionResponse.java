package dev.chetaningulkar.capacity.api.dto;

public record JiraConnectionResponse(
        boolean success,
        int status,
        String message,
        String displayName,
        String account
) {
}

