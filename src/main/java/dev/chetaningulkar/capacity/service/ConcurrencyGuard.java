package dev.chetaningulkar.capacity.service;

import org.springframework.web.server.ResponseStatusException;

import static org.springframework.http.HttpStatus.CONFLICT;

/**
 * Rejects a write built on a stale read.
 *
 * JPA's {@code @Version} only catches two transactions overlapping inside the server. A
 * REST client reads, thinks, and saves minutes later in a different transaction, so
 * without this check the second save simply overwrites the first and nobody is told.
 *
 * The check is opt-in: a client that sends no version keeps the previous behaviour, so
 * adding it did not break any existing caller.
 */
final class ConcurrencyGuard {

    private ConcurrencyGuard() {
    }

    static void requireCurrentVersion(Long expectedVersion, long actualVersion, String label) {
        if (expectedVersion == null || expectedVersion == actualVersion) {
            return;
        }
        throw new ResponseStatusException(CONFLICT,
                "Somebody else changed this " + label + " while you were editing it. "
                        + "Reload and apply your change again.");
    }
}
