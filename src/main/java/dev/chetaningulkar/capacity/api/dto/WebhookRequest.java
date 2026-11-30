package dev.chetaningulkar.capacity.api.dto;

import dev.chetaningulkar.capacity.model.WebhookEvent;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Registering a notification destination (story 7.9).
 *
 * The URL travels in only this direction. It is never returned, because a Slack or Teams
 * incoming-webhook URL is a bearer credential.
 */
public record WebhookRequest(
        @NotBlank @Size(max = 80) String label,
        @NotBlank @Size(max = 500) String url,
        @NotNull WebhookEvent event
) {
}
