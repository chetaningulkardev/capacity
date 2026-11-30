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
 * Two planners editing the same record must not silently overwrite each other.
 *
 * The version travels with the record on every read, so a client that sends it back gets
 * a conflict instead of destroying somebody else's work.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Concurrent edits")
class ConcurrencyApiTests {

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
                {"name":"Locking Team %s"}
                """.formatted(System.nanoTime()), 201));

        sprintId = idOf(post("/api/teams/%d/sprints".formatted(teamId), """
                {"name":"Sprint 1","startDate":"2026-04-01","endDate":"2026-04-14",
                 "workingDays":10,"hoursPerDay":8,"focusFactor":1.0}
                """, 201));
    }

    @Nested
    @DisplayName("sprints")
    class Sprints {

        @Test
        @DisplayName("carry the version they were read at")
        void exposesVersion() {
            JsonNode sprint = sprints().get(0);

            assertThat(sprint.has("version")).isTrue();
            assertThat(sprint.get("version").asLong()).isZero();
        }

        @Test
        @DisplayName("increment the version on every write")
        void incrementsVersion() {
            put("/api/sprints/%d".formatted(sprintId), sprintBody("Renamed", null), 200);

            assertThat(sprints().get(0).get("version").asLong()).isEqualTo(1);
        }

        @Test
        @DisplayName("reject a second save built on a stale read with 409")
        void rejectsStaleWrite() {
            long version = sprints().get(0).get("version").asLong();

            // Two planners both read version 0; the first save wins.
            put("/api/sprints/%d".formatted(sprintId), sprintBody("First planner", version), 200);

            String body = put("/api/sprints/%d".formatted(sprintId), sprintBody("Second planner", version), 409);
            assertThat(body).contains("Somebody else changed this");

            // The first planner's change survived, which is the whole point.
            assertThat(sprints().get(0).get("name").asText()).isEqualTo("First planner");
        }

        @Test
        @DisplayName("accept a save that carries the current version")
        void acceptsCurrentVersion() {
            put("/api/sprints/%d".formatted(sprintId), sprintBody("First", 0L), 200);
            put("/api/sprints/%d".formatted(sprintId), sprintBody("Second", 1L), 200);

            assertThat(sprints().get(0).get("name").asText()).isEqualTo("Second");
        }

        @Test
        @DisplayName("still accept a client that sends no version at all")
        void versionIsOptional() {
            put("/api/sprints/%d".formatted(sprintId), sprintBody("No version sent", null), 200);
        }

        private JsonNode sprints() {
            return objectMapper.readTree(get("/api/teams/%d/sprints".formatted(teamId), 200));
        }

        private String sprintBody(String name, Long version) {
            String versionField = version == null ? "" : ",\"version\":%d".formatted(version);
            return """
                    {"name":"%s","startDate":"2026-04-01","endDate":"2026-04-14",
                     "workingDays":10,"hoursPerDay":8,"focusFactor":1.0%s}
                    """.formatted(name, versionField);
        }
    }

    @Nested
    @DisplayName("stories")
    class Stories {

        @Test
        @DisplayName("reject a second save built on a stale read with 409")
        void rejectsStaleWrite() {
            long storyId = idOf(post("/api/sprints/%d/stories".formatted(sprintId), storyBody("Login", null), 201));

            put("/api/stories/%d".formatted(storyId), storyBody("Login v2", 0L), 200);
            put("/api/stories/%d".formatted(storyId), storyBody("Login v3", 0L), 409);
        }

        @Test
        @DisplayName("carry a version a client can send back")
        void exposesVersion() {
            String created = post("/api/sprints/%d/stories".formatted(sprintId), storyBody("Search", null), 201);
            long version = objectMapper.readTree(created).get("version").asLong();

            put("/api/stories/%d".formatted(objectMapper.readTree(created).get("id").asLong()),
                    storyBody("Search v2", version), 200);
        }

        private String storyBody(String title, Long version) {
            String versionField = version == null ? "" : ",\"version\":%d".formatted(version);
            return """
                    {"title":"%s","type":"STORY","memberId":null,"storyPoints":3,
                     "complexity":3,"status":"TODO","acceptance":""%s}
                    """.formatted(title, versionField);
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
