package dev.chetaningulkar.capacity.model;

import java.time.Instant;

public record AuditEvent(
        long id,
        Instant occurredAt,
        String username,
        String action,
        String entityType,
        Long entityId,
        String details
) {
}
