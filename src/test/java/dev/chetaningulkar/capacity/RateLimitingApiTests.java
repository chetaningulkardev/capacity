package dev.chetaningulkar.capacity;

import dev.chetaningulkar.capacity.config.AuthenticationRateLimitFilter;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * HTTP Basic re-authenticates on every request, so an unthrottled API is an open
 * invitation to guess passwords at request rate.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Authentication rate limiting")
class RateLimitingApiTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();

    @LocalServerPort
    private int port;

    @Autowired
    private AuthenticationRateLimitFilter rateLimitFilter;

    @BeforeEach
    @AfterEach
    void clearCounters() {
        // Otherwise one test's failures would block the next, and a real five-minute
        // window would have to elapse before the suite could continue.
        rateLimitFilter.reset();
    }

    @Test
    @DisplayName("blocks a client that keeps guessing, with 429 and a Retry-After")
    void blocksRepeatedFailures() {
        for (int attempt = 0; attempt < 10; attempt++) {
            assertThat(status("/api/teams", basic("admin:wrong-password"))).isEqualTo(401);
        }

        HttpResponse<String> blocked = send("/api/teams", basic("admin:wrong-password"));
        assertThat(blocked.statusCode()).isEqualTo(429);
        assertThat(blocked.headers().firstValue("Retry-After")).isPresent();
        assertThat(blocked.body()).contains("Too many failed sign-in attempts");
    }

    @Test
    @DisplayName("blocks the correct password too, so guessing cannot be resumed on a hit")
    void blockIsNotBypassedByFindingTheRightPassword() {
        for (int attempt = 0; attempt < 10; attempt++) {
            status("/api/teams", basic("admin:wrong-password"));
        }

        assertThat(status("/api/teams", basic("admin:admin123"))).isEqualTo(429);
    }

    @Test
    @DisplayName("forgets earlier typos once a sign-in succeeds")
    void successResetsTheCounter() {
        for (int attempt = 0; attempt < 9; attempt++) {
            assertThat(status("/api/teams", basic("admin:wrong-password"))).isEqualTo(401);
        }

        assertThat(status("/api/teams", basic("admin:admin123"))).isEqualTo(200);

        // The counter is back to zero: nine more failures still do not reach the limit.
        for (int attempt = 0; attempt < 9; attempt++) {
            assertThat(status("/api/teams", basic("admin:wrong-password"))).isEqualTo(401);
        }
        assertThat(status("/api/teams", basic("admin:admin123"))).isEqualTo(200);
    }

    @Test
    @DisplayName("leaves the SPA's own files reachable so the sign-in screen still renders")
    void doesNotThrottleTheFrontend() {
        for (int attempt = 0; attempt < 12; attempt++) {
            status("/api/teams", basic("admin:wrong-password"));
        }

        assertThat(status("/index.html", null)).isNotEqualTo(429);
    }

    // ---------- helpers ----------

    private int status(String path, String auth) {
        return send(path, auth).statusCode();
    }

    private HttpResponse<String> send(String path, String auth) {
        try {
            HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
            if (auth != null) {
                request.header("Authorization", auth);
            }
            return httpClient.send(request.GET().build(), HttpResponse.BodyHandlers.ofString());
        } catch (Exception e) {
            throw new IllegalStateException("GET " + path + " failed", e);
        }
    }

    private static String basic(String credentials) {
        return "Basic " + Base64.getEncoder().encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }
}
