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
 * The planning data that used to live in browser {@code localStorage}.
 *
 * The behaviours worth testing are the ones that were impossible before: a team default
 * that is the same for every planner, reserved hours and per-day overrides that the
 * capacity engine actually sees, and a commitment report keyed by sprint rather than by
 * whatever name somebody typed.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Sprint planning API")
class SprintPlanningApiTests {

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
                {"name":"Planning Team %s"}
                """.formatted(System.nanoTime()), plannerAuth, 201));

        memberId = idOf(post("/api/teams/%d/members".formatted(teamId), """
                {"name":"Asha","allocationPercent":1.0,"role":"Developer","skills":"Java, Angular"}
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
    @DisplayName("member profile")
    class MemberProfile {

        @Test
        @DisplayName("stores the role and skills instead of discarding them")
        void persistsProfile() {
            JsonNode member = objectMapper.readTree(
                    get("/api/teams/%d/members".formatted(teamId), plannerAuth, 200)).get(0);

            assertThat(member.get("role").asText()).isEqualTo("Developer");
            assertThat(member.get("skills").asText()).isEqualTo("Java, Angular");
        }
    }

    @Nested
    @DisplayName("sprint metadata")
    class SprintMetadata {

        @Test
        @DisplayName("a new sprint starts in PLANNING with no goal")
        void defaultsToPlanning() {
            JsonNode sprint = objectMapper.readTree(get("/api/teams/%d/sprints".formatted(teamId), plannerAuth, 200))
                    .get(0);

            assertThat(sprint.get("status").asText()).isEqualTo("PLANNING");
            assertThat(sprint.get("goal").isNull()).isTrue();
        }

        @Test
        @DisplayName("the goal and status survive a round trip")
        void persistsGoalAndStatus() {
            put("/api/sprints/%d".formatted(sprintId), """
                    {"name":"Sprint 1","startDate":"2026-04-01","endDate":"2026-04-14",
                     "workingDays":10,"hoursPerDay":8,"focusFactor":1.0,
                     "goal":"Ship the login page","status":"ACTIVE"}
                    """, plannerAuth, 200);

            JsonNode sprint = objectMapper.readTree(get("/api/teams/%d/sprints".formatted(teamId), plannerAuth, 200))
                    .get(0);
            assertThat(sprint.get("goal").asText()).isEqualTo("Ship the login page");
            assertThat(sprint.get("status").asText()).isEqualTo("ACTIVE");
        }

        @Test
        @DisplayName("an update that omits the goal keeps the one already agreed")
        void doesNotWipeGoalOnPartialEdit() {
            put("/api/sprints/%d".formatted(sprintId), """
                    {"name":"Sprint 1","startDate":"2026-04-01","endDate":"2026-04-14",
                     "workingDays":10,"hoursPerDay":8,"focusFactor":1.0,"goal":"Ship it"}
                    """, plannerAuth, 200);

            put("/api/sprints/%d".formatted(sprintId), """
                    {"name":"Sprint 1 renamed","startDate":"2026-04-01","endDate":"2026-04-14",
                     "workingDays":10,"hoursPerDay":8,"focusFactor":1.0}
                    """, plannerAuth, 200);

            JsonNode sprint = objectMapper.readTree(get("/api/teams/%d/sprints".formatted(teamId), plannerAuth, 200))
                    .get(0);
            assertThat(sprint.get("name").asText()).isEqualTo("Sprint 1 renamed");
            assertThat(sprint.get("goal").asText()).isEqualTo("Ship it");
        }
    }

    @Nested
    @DisplayName("team settings")
    class TeamSettings {

        @Test
        @DisplayName("a team that has never saved settings gets usable defaults")
        void returnsDefaults() {
            JsonNode settings = objectMapper.readTree(
                    get("/api/teams/%d/settings".formatted(teamId), plannerAuth, 200));

            assertThat(settings.get("teamId").asLong()).isEqualTo(teamId);
            assertThat(settings.get("hoursPerDay").asDouble()).isEqualTo(8.0);
            assertThat(settings.get("focusFactor").asDouble()).isEqualTo(0.85);
        }

        @Test
        @DisplayName("saving twice updates rather than failing on the primary key")
        void upsertsSettings() {
            put("/api/teams/%d/settings".formatted(teamId), """
                    {"focusFactor":0.8,"hoursPerDay":7.5,"workingDays":9,"hoursPerPoint":5}
                    """, plannerAuth, 200);

            String body = put("/api/teams/%d/settings".formatted(teamId), """
                    {"focusFactor":0.7,"hoursPerDay":6,"workingDays":8,"hoursPerPoint":4}
                    """, plannerAuth, 200);

            JsonNode settings = objectMapper.readTree(body);
            assertThat(settings.get("focusFactor").asDouble()).isEqualTo(0.7);
            assertThat(settings.get("workingDays").asInt()).isEqualTo(8);
        }

        @Test
        @DisplayName("rejects a focus factor outside 0..1 with a 4xx, never a 500")
        void rejectsInvalidFocusFactor() {
            put("/api/teams/%d/settings".formatted(teamId), """
                    {"focusFactor":1.5,"hoursPerDay":8,"workingDays":10,"hoursPerPoint":6}
                    """, plannerAuth, 400);
        }

        @Test
        @DisplayName("a viewer may read the settings but not change them")
        void enforcesRoles() {
            get("/api/teams/%d/settings".formatted(teamId), viewerAuth, 200);
            put("/api/teams/%d/settings".formatted(teamId), """
                    {"focusFactor":0.5,"hoursPerDay":8,"workingDays":10,"hoursPerPoint":6}
                    """, viewerAuth, 403);
        }
    }

    @Nested
    @DisplayName("reserved hours")
    class ReservedHours {

        @Test
        @DisplayName("are subtracted from the member's capacity")
        void affectCapacity() {
            double before = effectiveHours();

            put("/api/sprints/%d/reserved-hours".formatted(sprintId), """
                    {"memberId":%d,"hours":10}
                    """.formatted(memberId), plannerAuth, 200);

            assertThat(effectiveHours()).isEqualTo(before - 10);
        }

        @Test
        @DisplayName("setting them twice replaces the figure instead of doubling it")
        void upserts() {
            put("/api/sprints/%d/reserved-hours".formatted(sprintId), """
                    {"memberId":%d,"hours":10}
                    """.formatted(memberId), plannerAuth, 200);
            put("/api/sprints/%d/reserved-hours".formatted(sprintId), """
                    {"memberId":%d,"hours":4}
                    """.formatted(memberId), plannerAuth, 200);

            JsonNode rows = objectMapper.readTree(
                    get("/api/sprints/%d/reserved-hours".formatted(sprintId), plannerAuth, 200));
            assertThat(rows).hasSize(1);
            assertThat(rows.get(0).get("hours").asDouble()).isEqualTo(4);
        }

        @Test
        @DisplayName("are rejected for a member of another team")
        void rejectsForeignMember() {
            long otherTeam = idOf(post("/api/teams", """
                    {"name":"Other %s"}
                    """.formatted(System.nanoTime()), plannerAuth, 201));
            long otherMember = idOf(post("/api/teams/%d/members".formatted(otherTeam), """
                    {"name":"Ben","allocationPercent":1.0}
                    """, plannerAuth, 201));

            put("/api/sprints/%d/reserved-hours".formatted(sprintId), """
                    {"memberId":%d,"hours":4}
                    """.formatted(otherMember), plannerAuth, 400);
        }
    }

    @Nested
    @DisplayName("daily capacity overrides")
    class DailyOverrides {

        @Test
        @DisplayName("replace the standard hours for that day rather than adding to them")
        void adjustGrossHours() {
            double before = grossHours();

            // A four-hour day instead of the sprint's eight: four hours less, not four more.
            put("/api/sprints/%d/daily-capacity".formatted(sprintId), """
                    {"memberId":%d,"date":"2026-04-02","hours":4}
                    """.formatted(memberId), plannerAuth, 200);

            assertThat(grossHours()).isEqualTo(before - 4);
        }

        @Test
        @DisplayName("are refused outside the sprint window")
        void rejectsDateOutsideSprint() {
            put("/api/sprints/%d/daily-capacity".formatted(sprintId), """
                    {"memberId":%d,"date":"2026-05-30","hours":4}
                    """.formatted(memberId), plannerAuth, 400);
        }

        @Test
        @DisplayName("rejects weekend overrides because they cannot change working-day capacity")
        void rejectsWeekendOverride() {
            put("/api/sprints/%d/daily-capacity".formatted(sprintId), """
                    {"memberId":%d,"date":"2026-04-04","hours":4}
                    """.formatted(memberId), plannerAuth, 400);
        }
    }

    @Nested
    @DisplayName("burndown")
    class Burndown {

        @Test
        @DisplayName("records one point per day, replacing a repeated date")
        void recordsOnePointPerDay() {
            put("/api/sprints/%d/burndown".formatted(sprintId), """
                    {"date":"2026-04-01","remainingPoints":40}
                    """, plannerAuth, 200);
            put("/api/sprints/%d/burndown".formatted(sprintId), """
                    {"date":"2026-04-01","remainingPoints":35}
                    """, plannerAuth, 200);

            JsonNode points = objectMapper.readTree(
                    get("/api/sprints/%d/burndown".formatted(sprintId), plannerAuth, 200));
            assertThat(points).hasSize(1);
            assertThat(points.get(0).get("remainingPoints").asDouble()).isEqualTo(35);
        }

        @Test
        @DisplayName("can be cleared for a sprint")
        void clears() {
            put("/api/sprints/%d/burndown".formatted(sprintId), """
                    {"date":"2026-04-01","remainingPoints":40}
                    """, plannerAuth, 200);
            delete("/api/sprints/%d/burndown".formatted(sprintId), plannerAuth, 200);

            assertThat(objectMapper.readTree(
                    get("/api/sprints/%d/burndown".formatted(sprintId), plannerAuth, 200))).isEmpty();
        }
    }

    @Nested
    @DisplayName("commitments")
    class Commitments {

        @Test
        @DisplayName("belong to the sprint, so everyone reads the same report")
        void createsAndLists() {
            post("/api/sprints/%d/commitments".formatted(sprintId), """
                    {"teamName":"Squad A","scope":"Login","committedPoints":21,"confidence":"HIGH"}
                    """, plannerAuth, 201);
            post("/api/sprints/%d/commitments".formatted(sprintId), """
                    {"teamName":"Squad B","scope":"Reports","committedPoints":13,"confidence":"LOW"}
                    """, plannerAuth, 201);

            JsonNode rows = objectMapper.readTree(
                    get("/api/sprints/%d/commitments".formatted(sprintId), plannerAuth, 200));
            assertThat(rows).hasSize(2);
            assertThat(rows.get(0).get("position").asInt()).isZero();
            assertThat(rows.get(1).get("position").asInt()).isEqualTo(1);
        }

        @Test
        @DisplayName("can be edited and removed")
        void updatesAndDeletes() {
            long id = idOf(post("/api/sprints/%d/commitments".formatted(sprintId), """
                    {"teamName":"Squad A","committedPoints":21,"confidence":"HIGH"}
                    """, plannerAuth, 201));

            put("/api/commitments/%d".formatted(id), """
                    {"teamName":"Squad A","committedPoints":18,"confidence":"MEDIUM"}
                    """, plannerAuth, 200);
            delete("/api/commitments/%d".formatted(id), plannerAuth, 200);

            assertThat(objectMapper.readTree(
                    get("/api/sprints/%d/commitments".formatted(sprintId), plannerAuth, 200))).isEmpty();
        }
    }

    @Nested
    @DisplayName("deleting a sprint")
    class SprintDeletion {

        @Test
        @DisplayName("takes its planning data with it instead of failing on a foreign key")
        void cascades() {
            put("/api/sprints/%d/reserved-hours".formatted(sprintId), """
                    {"memberId":%d,"hours":4}
                    """.formatted(memberId), plannerAuth, 200);
            put("/api/sprints/%d/daily-capacity".formatted(sprintId), """
                    {"memberId":%d,"date":"2026-04-02","hours":4}
                    """.formatted(memberId), plannerAuth, 200);
            put("/api/sprints/%d/burndown".formatted(sprintId), """
                    {"date":"2026-04-01","remainingPoints":40}
                    """, plannerAuth, 200);
            post("/api/sprints/%d/commitments".formatted(sprintId), """
                    {"teamName":"Squad A","committedPoints":21,"confidence":"HIGH"}
                    """, plannerAuth, 201);

            delete("/api/sprints/%d".formatted(sprintId), plannerAuth, 200);

            get("/api/sprints/%d/burndown".formatted(sprintId), plannerAuth, 404);
        }
    }

    // ---------- helpers ----------

    private double effectiveHours() {
        return capacityRow().get("effectiveHours").asDouble();
    }

    private double grossHours() {
        return capacityRow().get("grossHours").asDouble();
    }

    private JsonNode capacityRow() {
        JsonNode capacity = objectMapper.readTree(
                get("/api/sprints/%d/capacity".formatted(sprintId), plannerAuth, 200));
        return capacity.get("memberCapacities").get(0);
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
