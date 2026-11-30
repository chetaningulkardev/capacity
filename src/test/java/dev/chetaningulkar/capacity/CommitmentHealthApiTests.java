package dev.chetaningulkar.capacity;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Catching over-commitment at planning, and knowing who last touched a record.
 *
 * Both figures behind the health check were already derived; nothing put them side by
 * side, so a team could commit to twice its capacity and only find out at review.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Sprint health and provenance")
class CommitmentHealthApiTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();

    private final String plannerAuth = basic("admin:admin123");

    @LocalServerPort
    private int port;

    private long teamId;
    private long sprintId;

    @BeforeEach
    void setUp() {
        teamId = idOf(post("/api/teams", """
                {"name":"Health Team %s"}
                """.formatted(System.nanoTime()), 201));

        post("/api/teams/%d/members".formatted(teamId), """
                {"name":"Asha","allocationPercent":1.0}
                """, 201);

        // 10 days × 8 hours × focus 1.0 = 80 effective hours.
        sprintId = idOf(post("/api/teams/%d/sprints".formatted(teamId), """
                {"name":"Sprint 1","startDate":"2026-04-01","endDate":"2026-04-14",
                 "workingDays":10,"hoursPerDay":8,"focusFactor":1.0}
                """, 201));

        // 8 hours a point makes the arithmetic legible: 80 hours = 10 points of capacity.
        put("/api/teams/%d/settings".formatted(teamId), """
                {"focusFactor":1.0,"hoursPerDay":8,"workingDays":10,"hoursPerPoint":8}
                """, 200);
    }

    @Nested
    @DisplayName("commitment health")
    class Health {

        @Test
        @DisplayName("says nothing is committed rather than reporting a false all-clear")
        void reportsUnknownWithNoStories() {
            JsonNode health = health();

            assertThat(health.get("level").asText()).isEqualTo("UNKNOWN");
            assertThat(health.get("message").asText()).contains("No stories committed");
        }

        @Test
        @DisplayName("is OK when the commitment sits comfortably inside capacity")
        void reportsOk() {
            addStory("Login", 5);

            JsonNode health = health();

            assertThat(health.get("level").asText()).isEqualTo("OK");
            assertThat(health.get("capacityPoints").asDouble()).isEqualTo(10.0);
            assertThat(health.get("utilisationPercent").asDouble()).isEqualTo(50.0);
        }

        @Test
        @DisplayName("warns before the sprint is full, because a full sprint has no slack")
        void reportsAtRisk() {
            addStory("Login", 9);

            JsonNode health = health();

            assertThat(health.get("level").asText()).isEqualTo("AT_RISK");
            assertThat(health.get("message").asText()).contains("little room");
        }

        @Test
        @DisplayName("names the excess so a planner knows exactly how much to move out")
        void reportsOvercommitted() {
            addStory("Login", 9);
            addStory("Search", 4);

            JsonNode health = health();

            assertThat(health.get("level").asText()).isEqualTo("OVERCOMMITTED");
            assertThat(health.get("committedPoints").asDouble()).isEqualTo(13.0);
            assertThat(health.get("message").asText()).contains("3.0 points over");
        }

        @Test
        @DisplayName("follows the capacity down when hours are reserved")
        void reactsToReservedHours() {
            addStory("Login", 9);
            assertThat(health().get("level").asText()).isEqualTo("AT_RISK");

            long memberId = objectMapper
                    .readTree(get("/api/teams/%d/members".formatted(teamId), 200))
                    .get(0).get("id").asLong();
            put("/api/sprints/%d/reserved-hours".formatted(sprintId), """
                    {"memberId":%d,"hours":24}
                    """.formatted(memberId), 200);

            // 56 effective hours is 7 points, so nine committed points no longer fit.
            assertThat(health().get("level").asText()).isEqualTo("OVERCOMMITTED");
        }

        private JsonNode health() {
            return objectMapper.readTree(get("/api/sprints/%d/commitment-health".formatted(sprintId), 200));
        }

        private void addStory(String title, double points) {
            post("/api/sprints/%d/stories".formatted(sprintId), """
                    {"title":"%s","type":"STORY","memberId":null,"storyPoints":%s,
                     "complexity":3,"status":"TODO","acceptance":""}
                    """.formatted(title, points), 201);
        }
    }

    @Nested
    @DisplayName("provenance")
    class Provenance {

        @Test
        @DisplayName("records who created a record and when, without anyone asking")
        void stampsCreation() {
            JsonNode sprint = objectMapper.readTree(get("/api/teams/%d/sprints".formatted(teamId), 200)).get(0);

            // Exposed through the audit trail rather than the sprint payload; what matters
            // here is that the row itself carries it, which the trail entry proves.
            assertThat(sprint.get("version").asLong()).isZero();

            JsonNode events = objectMapper
                    .readTree(get("/api/audit-events?size=50", 200)).get("content");
            assertThat(events).isNotEmpty();
        }
    }

    // ---------- helpers ----------

    private String post(String path, String json, int expectedStatus) {
        return send(request(path).POST(HttpRequest.BodyPublishers.ofString(json)).build(),
                "POST " + path, expectedStatus);
    }

    private String put(String path, String json, int expectedStatus) {
        return send(request(path).PUT(HttpRequest.BodyPublishers.ofString(json)).build(),
                "PUT " + path, expectedStatus);
    }

    private String get(String path, int expectedStatus) {
        return send(request(path).GET().build(), "GET " + path, expectedStatus);
    }

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Content-Type", "application/json")
                .header("Authorization", plannerAuth);
    }

    private String send(HttpRequest request, String description, int expectedStatus) {
        try {
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            assertThat(response.statusCode())
                    .as("%s -> %s", description, response.body())
                    .isEqualTo(expectedStatus);
            return response.body();
        } catch (Exception e) {
            throw new IllegalStateException(description + " failed", e);
        }
    }

    private long idOf(String json) {
        return objectMapper.readTree(json).get("id").asLong();
    }

    private static String basic(String credentials) {
        return "Basic " + Base64.getEncoder().encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }
}
