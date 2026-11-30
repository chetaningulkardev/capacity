package dev.chetaningulkar.capacity.model;

/**
 * A destination for outbound notifications (story 7.9).
 *
 * The URL is deliberately **not** part of this record. A Slack or Teams incoming-webhook
 * URL is a bearer credential: anyone holding it can post into the channel. Returning it
 * from the API would put it in every browser cache and every screenshot of the settings
 * page, so it is write-only — set it, or replace it, but never read it back.
 */
public record Webhook(
        Long id,
        long teamId,
        String label,
        WebhookEvent event,
        boolean enabled,
        /** Enough to confirm which URL is configured without disclosing it. */
        String urlHint,
        long version
) {
}
