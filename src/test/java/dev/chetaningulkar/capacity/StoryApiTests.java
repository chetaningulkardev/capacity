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
 * Story 2.5 — sprint stories are server-side.
 *
 * The important behaviours are the ones that used to be impossible while the data lived
 * in `localStorage`: totals derived from the stories themselves, assignees validated
 * against the owning team, and stories surviving a member being removed.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Stories API")
class StoryApiTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();

    private final String plannerAuth = basic("admin:admin123");
    private final String viewerAuth = basic("viewer:viewer123");

    @LocalServerPort
    private int port;

    private long teamId;
    private long memberId;
    private long sprintId;

    @BeforeEach
    void setUp() {
        teamId = idOf(post("/api/teams", """
                {"name":"Story Team %s"}
                """.formatted(System.nanoTime()), plannerAuth, 201));

        memberId = idOf(post("/api/teams/%d/members".formatted(teamId), """
                {"name":"Asha","allocationPercent":1.0}
                """, plannerAuth, 201));

        sprintId = idOf(post("/api/teams/%d/sprints".formatted(teamId), """
                {
                  "name":"Sprint 1",
                  "startDate":"2026-04-01",
                  "endDate":"2026-04-14",
                  "workingDays":10,
                  "hoursPerDay":8,
                  "focusFactor":1.0
                }
                """, plannerAuth, 201));
    }

    @Nested
    @DisplayName("CRUD")
    class Crud {

        @Test
        @DisplayName("creates a story and returns 201 with its id")
        void createsStory() {
            String body = post("/api/sprints/%d/stories".formatted(sprintId), """
                    {"title":"Login page","type":"STORY","memberId":%d,"storyPoints":5,
                     "complexity":3,"status":"TODO","acceptance":"Given a user..."}
                    """.formatted(memberId), plannerAuth, 201);

            JsonNode story = objectMapper.readTree(body);
            assertThat(story.get("id").asLong()).isPositive();
            assertThat(story.get("title").asText()).isEqualTo("Login page");
            assertThat(story.get("memberId").asLong()).isEqualTo(memberId);
            assertThat(story.get("sprintId").asLong()).isEqualTo(sprintId);
        }

        @Test
        @DisplayName("lists stories for a sprint")
        void listsStories() {
            post("/api/sprints/%d/stories".formatted(sprintId), story("First", 3), plannerAuth, 201);
            post("/api/sprints/%d/stories".formatted(sprintId), story("Second", 5), plannerAuth, 201);

            JsonNode list = objectMapper.readTree(
                    get("/api/sprints/%d/stories".formatted(sprintId), plannerAuth, 200));

            assertThat(list).hasSize(2);
        }

        @Test
        @DisplayName("updates a story in place")
        void updatesStory() {
            long storyId = idOf(post("/api/sprints/%d/stories".formatted(sprintId),
                    story("Draft", 3), plannerAuth, 201));

            String body = put("/api/stories/%d".formatted(storyId), """
                    {"title":"Refined","type":"BUG","memberId":null,"storyPoints":8,
                     "complexity":5,"status":"DONE","acceptance":""}
                    """, plannerAuth, 200);

            JsonNode story = objectMapper.readTree(body);
            assertThat(story.get("title").asText()).isEqualTo("Refined");
            assertThat(story.get("type").asText()).isEqualTo("BUG");
            assertThat(story.get("status").asText()).isEqualTo("DONE");
            assertThat(story.get("memberId").isNull()).isTrue();
        }

        @Test
        @DisplayName("deletes a story and returns 204")
        void deletesStory() {
            long storyId = idOf(post("/api/sprints/%d/stories".formatted(sprintId),
                    story("Temporary", 2), plannerAuth, 201));

            delete("/api/stories/%d".formatted(storyId), plannerAuth, 204);

            JsonNode list = objectMapper.readTree(
                    get("/api/sprints/%d/stories".formatted(sprintId), plannerAuth, 200));
            assertThat(list).isEmpty();
        }

        @Test
        @DisplayName("returns 404 for an unknown sprint")
        void unknownSprint() {
            get("/api/sprints/999999/stories", plannerAuth, 404);
        }
    }

    @Nested
    @DisplayName("Derived totals")
    class Totals {

        @Test
        @DisplayName("committed and delivered points come from the stories, not from input")
        void summaryIsDerived() {
            post("/api/sprints/%d/stories".formatted(sprintId), """
                    {"title":"Done work","type":"STORY","memberId":null,"storyPoints":5,
                     "complexity":2,"status":"DONE","acceptance":""}
                    """, plannerAuth, 201);
            post("/api/sprints/%d/stories".formatted(sprintId), """
                    {"title":"Unfinished","type":"STORY","memberId":null,"storyPoints":3,
                     "complexity":4,"status":"IN_PROGRESS","acceptance":""}
                    """, plannerAuth, 201);

            JsonNode summary = objectMapper.readTree(
                    get("/api/sprints/%d/stories/summary".formatted(sprintId), plannerAuth, 200));

            assertThat(summary.get("totalStories").asInt()).isEqualTo(2);
            assertThat(summary.get("doneStories").asInt()).isEqualTo(1);
            assertThat(summary.get("committedPoints").asDouble()).isEqualTo(8.0);
            assertThat(summary.get("deliveredPoints").asDouble()).isEqualTo(5.0);
            assertThat(summary.get("averageComplexity").asDouble()).isEqualTo(3.0);
            assertThat(summary.get("progressPercent").asDouble()).isEqualTo(62.5);
        }

        @Test
        @DisplayName("an empty sprint reports zero rather than dividing by zero")
        void emptySprintSummary() {
            JsonNode summary = objectMapper.readTree(
                    get("/api/sprints/%d/stories/summary".formatted(sprintId), plannerAuth, 200));

            assertThat(summary.get("committedPoints").asDouble()).isZero();
            assertThat(summary.get("progressPercent").asDouble()).isZero();
        }
    }

    @Nested
    @DisplayName("Validation & integrity")
    class Validation {

        @Test
        @DisplayName("rejects a blank title with a field-level error")
        void rejectsBlankTitle() {
            String body = post("/api/sprints/%d/stories".formatted(sprintId), """
                    {"title":"","type":"STORY","memberId":null,"storyPoints":3,
                     "complexity":3,"status":"TODO","acceptance":""}
                    """, plannerAuth, 400);

            assertThat(objectMapper.readTree(body).get("errors").get("title").asText()).isNotBlank();
        }

        @Test
        @DisplayName("rejects complexity outside 1..5")
        void rejectsComplexityOutOfRange() {
            post("/api/sprints/%d/stories".formatted(sprintId), """
                    {"title":"Too complex","type":"STORY","memberId":null,"storyPoints":3,
                     "complexity":9,"status":"TODO","acceptance":""}
                    """, plannerAuth, 400);
        }

        @Test
        @DisplayName("refuses an assignee from a different team")
        void refusesForeignAssignee() {
            long otherTeamId = idOf(post("/api/teams", """
                    {"name":"Other Team %s"}
                    """.formatted(System.nanoTime()), plannerAuth, 201));
            long outsiderId = idOf(post("/api/teams/%d/members".formatted(otherTeamId), """
                    {"name":"Outsider","allocationPercent":1.0}
                    """, plannerAuth, 201));

            post("/api/sprints/%d/stories".formatted(sprintId), """
                    {"title":"Wrong team","type":"STORY","memberId":%d,"storyPoints":3,
                     "complexity":3,"status":"TODO","acceptance":""}
                    """.formatted(outsiderId), plannerAuth, 400);
        }

        @Test
        @DisplayName("removing a member unassigns their stories instead of deleting them")
        void memberDeletionUnassigns() {
            post("/api/sprints/%d/stories".formatted(sprintId), """
                    {"title":"Owned work","type":"STORY","memberId":%d,"storyPoints":5,
                     "complexity":3,"status":"TODO","acceptance":""}
                    """.formatted(memberId), plannerAuth, 201);

            // Legacy delete endpoints still return 200 (backlog defect D6).
            delete("/api/members/%d".formatted(memberId), plannerAuth, 200);

            JsonNode list = objectMapper.readTree(
                    get("/api/sprints/%d/stories".formatted(sprintId), plannerAuth, 200));

            assertThat(list).as("the work must survive the person leaving").hasSize(1);
            assertThat(list.get(0).get("memberId").isNull()).isTrue();

            JsonNode summary = objectMapper.readTree(
                    get("/api/sprints/%d/stories/summary".formatted(sprintId), plannerAuth, 200));
            assertThat(summary.get("committedPoints").asDouble()).isEqualTo(5.0);
        }

        @Test
        @DisplayName("deleting a sprint removes its stories")
        void sprintDeletionCascades() {
            post("/api/sprints/%d/stories".formatted(sprintId), story("Doomed", 3), plannerAuth, 201);

            delete("/api/sprints/%d".formatted(sprintId), plannerAuth, 200);

            get("/api/sprints/%d/stories".formatted(sprintId), plannerAuth, 404);
        }
    }

    @Nested
    @DisplayName("Access control")
    class Access {

        @Test
        @DisplayName("a viewer can read but not write")
        void viewerIsReadOnly() {
            get("/api/sprints/%d/stories".formatted(sprintId), viewerAuth, 200);
            post("/api/sprints/%d/stories".formatted(sprintId), story("Nope", 3), viewerAuth, 403);
        }
    }

    // ---------- helpers ----------

    private static String story(String title, double points) {
        return """
                {"title":"%s","type":"STORY","memberId":null,"storyPoints":%s,
                 "complexity":3,"status":"TODO","acceptance":""}
                """.formatted(title, points);
    }

    private String post(String path, String json, String auth, int expectedStatus) {
        return send(request(path, auth).POST(HttpRequest.BodyPublishers.ofString(json)).build(),
                "POST " + path, expectedStatus);
    }

    private String put(String path, String json, String auth, int expectedStatus) {
        return send(request(path, auth).PUT(HttpRequest.BodyPublishers.ofString(json)).build(),
                "PUT " + path, expectedStatus);
    }

    private String get(String path, String auth, int expectedStatus) {
        return send(request(path, auth).GET().build(), "GET " + path, expectedStatus);
    }

    private String delete(String path, String auth, int expectedStatus) {
        return send(request(path, auth).DELETE().build(), "DELETE " + path, expectedStatus);
    }

    private HttpRequest.Builder request(String path, String auth) {
        return HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Content-Type", "application/json")
                .header("Authorization", auth);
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
        return "Basic " + Base64.getEncoder()
                .encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }
}

