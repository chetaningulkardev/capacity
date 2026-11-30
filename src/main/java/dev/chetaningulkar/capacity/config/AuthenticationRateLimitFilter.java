package dev.chetaningulkar.capacity.config;

import dev.chetaningulkar.capacity.service.AuditService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Throttles repeated failed sign-in attempts from one address.
 *
 * HTTP Basic re-authenticates on every single request, so an unthrottled endpoint is an
 * open invitation to guess passwords at request rate. Bcrypt makes each attempt slow, but
 * slow is not the same as bounded.
 *
 * Successful requests reset the counter, so somebody who mistypes a password twice and
 * then gets it right is never locked out. The block is a cooling-off window rather than a
 * lockout: nothing an attacker does can disable another person's account.
 *
 * State is per-instance and in memory, which is the right trade-off at this scale. A
 * multi-instance deployment would need shared state (Redis or a gateway rule) for this to
 * hold across the fleet, and that is noted in the roadmap rather than pretended away.
 */
@Component
public class AuthenticationRateLimitFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(AuthenticationRateLimitFilter.class);

    /** Generous enough for genuine mistakes, tight enough to make guessing pointless. */
    static final int MAX_FAILURES = 10;
    static final Duration BLOCK_DURATION = Duration.ofMinutes(5);
    private static final Duration FAILURE_WINDOW = Duration.ofMinutes(15);

    private final Map<String, Attempts> attemptsByClient = new ConcurrentHashMap<>();
    private final AuditService auditService;

    public AuthenticationRateLimitFilter(AuditService auditService) {
        this.auditService = auditService;
    }

    /** Only guards the API; the SPA's own static files carry no credentials. */
    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith("/api/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String client = clientKey(request);
        Attempts attempts = attemptsByClient.get(client);

        if (attempts != null && attempts.isBlocked()) {
            long retryAfter = attempts.secondsUntilUnblocked();
            log.warn("Blocked request from {} — too many failed sign-in attempts", client);
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setHeader("Retry-After", String.valueOf(retryAfter));
            response.setContentType("application/problem+json");
            response.getWriter().write("""
                    {"type":"https://capacity-management.dev/problems/429","title":"Too many requests",\
                    "status":429,"detail":"Too many failed sign-in attempts. Try again in %d seconds."}"""
                    .formatted(retryAfter));
            return;
        }

        filterChain.doFilter(request, response);

        if (response.getStatus() == HttpStatus.UNAUTHORIZED.value()) {
            recordFailure(client, request);
        } else if (response.getStatus() < HttpStatus.BAD_REQUEST.value()) {
            // A request that got through proves the credentials are right, so earlier
            // typos must not accumulate towards a block.
            attemptsByClient.remove(client);
        }
    }

    private void recordFailure(String client, HttpServletRequest request) {
        Attempts attempts = attemptsByClient.compute(client,
                (key, existing) -> existing == null || existing.isStale() ? new Attempts() : existing);
        int failures = attempts.recordFailure();
        if (failures == MAX_FAILURES) {
            log.warn("Rate limiting {} after {} failed sign-in attempts", client, failures);
            auditService.recordAs("anonymous", "AUTH_RATE_LIMITED", "Security", null,
                    "client=" + client + " path=" + request.getRequestURI());
        }
    }

    /**
     * Identifies the caller.
     *
     * {@code X-Forwarded-For} is honoured because a packaged deployment sits behind a
     * proxy, where every request would otherwise share the proxy's address and one user's
     * typos would lock out everybody.
     */
    private String clientKey(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }

    /**
     * Clears the counters.
     *
     * Public only so tests do not have to wait out a real five-minute block; nothing in
     * the application calls it, and no endpoint routes to it.
     */
    public void reset() {
        attemptsByClient.clear();
    }

    private static final class Attempts {

        private final AtomicInteger failures = new AtomicInteger();
        private volatile Instant lastFailure = Instant.now();
        private volatile Instant blockedUntil = Instant.EPOCH;

        int recordFailure() {
            lastFailure = Instant.now();
            int count = failures.incrementAndGet();
            if (count >= MAX_FAILURES) {
                blockedUntil = Instant.now().plus(BLOCK_DURATION);
            }
            return count;
        }

        boolean isBlocked() {
            return Instant.now().isBefore(blockedUntil);
        }

        long secondsUntilUnblocked() {
            return Math.max(1, Duration.between(Instant.now(), blockedUntil).toSeconds());
        }

        /** Old failures are forgotten so an occasional typo never accumulates into a block. */
        boolean isStale() {
            return !isBlocked() && Duration.between(lastFailure, Instant.now()).compareTo(FAILURE_WINDOW) > 0;
        }
    }
}
