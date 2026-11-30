package dev.chetaningulkar.capacity;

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
 * Stories 7.2 and 7.3 — the scenario planner and the completion forecast.
 *
 * These are the two features the backlog identifies as justifying the tool over a
 * spreadsheet, so the tests are about whether the answers are trustworthy rather than
 * whether the endpoints respond.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Planning intelligence")
class PlanningIntelligenceApiTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final String plannerAuth = basic("admin:admin123");
    private final String viewerAuth = basic("viewer:viewer123");

    @LocalServerPort
    private int port;

    private long teamId;
    private long sprintId;

    /**
     * Builds the team this class needs rather than leaning on the seeded demo data.
     *
     * The demo dataset advertises "six sprints of history" but leaves every one of them in
     * PLANNING with no delivered points, so it supplies no velocity at all — the forecast
     * correctly refuses it. Owning the fixture also means the arithmetic below is legible:
     * a focus factor of 1.0 and 8 hours per point make 80 hours exactly 10 points.
     */
    @org.junit.jupiter.api.BeforeEach
    void setUp() {
        teamId = post("/api/teams", "{\"name\":\"Intelligence %s\"}".formatted(System.nanoTime()),
                plannerAuth, 201).path("id").asLong();

        post("/api/teams/%d/members".formatted(teamId),
                "{\"name\":\"Asha\",\"allocationPercent\":1.0}", plannerAuth, 201);
        post("/api/teams/%d/members".formatted(teamId),
                "{\"name\":\"Ben\",\"allocationPercent\":0.5}", plannerAuth, 201);

        put("/api/teams/%d/settings".formatted(teamId),
                "{\"focusFactor\":1.0,\"hoursPerDay\":8,\"workingDays\":10,\"hoursPerPoint\":8}",
                plannerAuth, 200);

        sprintId = createSprint("Current", "2026-04-01", "2026-04-14");

        // Four closed sprints delivering 20, 30, 25 and 35 points. Deliberately varied:
        // a flat history would let a mean-based forecast pass a test only Monte Carlo
        // should, and the spread is the entire point of the feature.
        closedSprintDelivering("History 1", "2026-01-05", "2026-01-16", 20);
        closedSprintDelivering("History 2", "2026-01-19", "2026-01-30", 30);
        closedSprintDelivering("History 3", "2026-02-02", "2026-02-13", 25);
        closedSprintDelivering("History 4", "2026-02-16", "2026-02-27", 35);
    }

    private long createSprint(String name, String start, String end) {
        return post("/api/teams/%d/sprints".formatted(teamId), """
                {"name":"%s","startDate":"%s","endDate":"%s",
                 "workingDays":10,"hoursPerDay":8,"focusFactor":1.0}
                """.formatted(name, start, end), plannerAuth, 201).path("id").asLong();
    }

    /** A sprint that ran, delivered its points and closed — one data point of velocity. */
    private void closedSprintDelivering(String name, String start, String end, double points) {
        long id = createSprint(name, start, end);
        post("/api/sprints/%d/stories".formatted(id), """
                {"title":"Delivered","type":"STORY","memberId":null,"storyPoints":%s,
                 "complexity":3,"status":"DONE","acceptance":""}
                """.formatted(points), plannerAuth, 201);
        put("/api/sprints/%d".formatted(id), """
                {"name":"%s","startDate":"%s","endDate":"%s","workingDays":10,
                 "hoursPerDay":8,"focusFactor":1.0,"status":"CLOSED"}
                """.formatted(name, start, end), plannerAuth, 200);
    }

    @Nested
    @DisplayName("Scenario planner")
    class ScenarioPlanner {

        @Test
        @DisplayName("an empty scenario returns the plan unchanged")
        void emptyScenarioChangesNothing() {
            
            JsonNode comparison = post("/api/sprints/" + sprintId + "/capacity/scenario", "{}", plannerAuth, 200);

            // The baseline is the answer when nothing was asked. A non-zero delta here
            // would mean the scenario path and the real path disagree about the same
            // sprint, which is the failure this whole design exists to prevent.
            assertThat(comparison.path("deltaEffectiveHours").asDouble()).isZero();
            assertThat(comparison.path("scenario").path("totalEffectiveHours").asDouble())
                    .isEqualTo(comparison.path("baseline").path("totalEffectiveHours").asDouble());
        }

        @Test
        @DisplayName("extra leave reduces capacity by the hours taken, after the focus factor")
        void extraLeaveReducesCapacity() {
            JsonNode baseline = get("/api/sprints/" + sprintId + "/capacity", plannerAuth, 200);
            long memberId = baseline.path("memberCapacities").get(0).path("memberId").asLong();
            double focusFactor = baseline.path("focusFactor").asDouble();

            JsonNode comparison = post("/api/sprints/" + sprintId + "/capacity/scenario",
                    """
                            {"extraLeave":[{"memberId":%d,"hours":16}]}
                            """.formatted(memberId), plannerAuth, 200);

            // 16 hours of leave costs 16 × focusFactor of *effective* capacity, not 16.
            // Reporting the raw hours would overstate the loss every time.
            assertThat(comparison.path("deltaEffectiveHours").asDouble())
                    .isCloseTo(-16 * focusFactor, org.assertj.core.data.Offset.offset(0.5));
        }

        @Test
        @DisplayName("removing a member removes exactly their contribution")
        void removingAMemberRemovesTheirContribution() {
            JsonNode baseline = get("/api/sprints/" + sprintId + "/capacity", plannerAuth, 200);
            JsonNode member = baseline.path("memberCapacities").get(0);
            long memberId = member.path("memberId").asLong();
            double theirEffective = member.path("effectiveHours").asDouble();

            JsonNode comparison = post("/api/sprints/" + sprintId + "/capacity/scenario",
                    """
                            {"absentMembers":[%d]}
                            """.formatted(memberId), plannerAuth, 200);

            assertThat(comparison.path("deltaEffectiveHours").asDouble())
                    .isCloseTo(-theirEffective, org.assertj.core.data.Offset.offset(0.5));
            assertThat(comparison.path("scenario").path("memberCapacities").size())
                    .isEqualTo(baseline.path("memberCapacities").size() - 1);
        }

        @Test
        @DisplayName("a hypothetical hire adds capacity without being saved")
        void aHypotheticalHireIsNotSaved() {
            int before = get("/api/sprints/" + sprintId + "/capacity", plannerAuth, 200)
                    .path("memberCapacities").size();

            JsonNode comparison = post("/api/sprints/" + sprintId + "/capacity/scenario",
                    """
                            {"extraMembers":[{"name":"New Hire","allocationPercent":1.0}]}
                            """, plannerAuth, 200);

            assertThat(comparison.path("deltaEffectiveHours").asDouble()).isPositive();

            // The whole promise of a scenario: asking the question leaves no trace.
            assertThat(get("/api/sprints/" + sprintId + "/capacity", plannerAuth, 200)
                    .path("memberCapacities").size()).isEqualTo(before);
        }

        @Test
        @DisplayName("reports the loss in story points as well as hours")
        void reportsStoryPointsToo() {
            long memberId = get("/api/sprints/" + sprintId + "/capacity", plannerAuth, 200)
                    .path("memberCapacities").get(0).path("memberId").asLong();

            JsonNode comparison = post("/api/sprints/" + sprintId + "/capacity/scenario",
                    """
                            {"extraLeave":[{"memberId":%d,"hours":40}]}
                            """.formatted(memberId), plannerAuth, 200);

            // "You lose 32 hours" needs converting before a team can act on it; points are
            // the unit they commit in.
            assertThat(comparison.path("deltaStoryPoints").asDouble()).isNegative();
        }

        @Test
        @DisplayName("a viewer may ask a hypothetical question")
        void aViewerMayAsk() {
            // Asking what-if is reading. A Scrum Master who cannot edit the sprint still
            // has to be able to argue about it with evidence.
            post("/api/sprints/" + sprintId + "/capacity/scenario", "{}", viewerAuth, 200);
        }
    }

    @Nested
    @DisplayName("Completion forecast")
    class Forecast {

        @Test
        @DisplayName("gives more sprints at higher confidence")
        void higherConfidenceCostsMoreSprints() {
            JsonNode forecast = get("/api/teams/" + teamId + "/forecast?backlogPoints=100", plannerAuth, 200);

            JsonNode percentiles = forecast.path("percentiles");
            assertThat(percentiles).isNotEmpty();

            int previous = 0;
            for (JsonNode percentile : percentiles) {
                int sprints = percentile.path("sprints").asInt();
                // Monotonic by definition: being more certain cannot take less time. If
                // this ever fails the percentile arithmetic is wrong.
                assertThat(sprints).isGreaterThanOrEqualTo(previous);
                previous = sprints;
            }
            assertThat(previous).isPositive();
        }

        @Test
        @DisplayName("shows the sample it was derived from")
        void showsItsWorking() {
            JsonNode forecast = get("/api/teams/" + teamId + "/forecast?backlogPoints=50", plannerAuth, 200);

            // A forecast that hides its inputs invites more trust than it has earned; three
            // sprints of history and thirty are very different answers.
            assertThat(forecast.path("sampleSprints").asInt()).isGreaterThanOrEqualTo(3);
            assertThat(forecast.path("observedVelocities")).isNotEmpty();
            assertThat(forecast.path("trials").asInt()).isPositive();
        }

        @Test
        @DisplayName("is stable, so the same question gives the same answer")
        void isStable() {
            JsonNode first = get("/api/teams/" + teamId + "/forecast?backlogPoints=80", plannerAuth, 200);
            JsonNode second = get("/api/teams/" + teamId + "/forecast?backlogPoints=80", plannerAuth, 200);

            // A forecast that shifts on every refresh reads as noise and gets ignored.
            assertThat(first.path("percentiles").toString())
                    .isEqualTo(second.path("percentiles").toString());
        }

        @Test
        @DisplayName("more work takes at least as long")
        void moreWorkTakesLonger() {
            int small = worstCase(get("/api/teams/" + teamId + "/forecast?backlogPoints=20", plannerAuth, 200));
            int large = worstCase(get("/api/teams/" + teamId + "/forecast?backlogPoints=200", plannerAuth, 200));

            assertThat(large).isGreaterThan(small);
        }

        @Test
        @DisplayName("refuses a backlog of zero rather than answering nonsense")
        void refusesZeroBacklog() {
            get("/api/teams/" + teamId + "/forecast?backlogPoints=0", plannerAuth, 400);
        }

        @Test
        @DisplayName("refuses to forecast a team with too little history")
        void refusesWithoutEnoughHistory() {
            long emptyTeamId = post("/api/teams", "{\"name\":\"Forecast Test " + System.nanoTime() + "\"}",
                    plannerAuth, 201).path("id").asLong();

            // Better to say "not enough history" than to print a confidence interval
            // derived from one sprint, which would be believed.
            String body = getBody("/api/teams/" + emptyTeamId + "/forecast?backlogPoints=50", plannerAuth, 400);
            assertThat(body).contains("completed sprints");
        }
    }

    private int worstCase(JsonNode forecast) {
        JsonNode percentiles = forecast.path("percentiles");
        return percentiles.get(percentiles.size() - 1).path("sprints").asInt();
    }

    private JsonNode put(String path, String body, String auth, int expectedStatus) {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path))
                .header("Authorization", auth)
                .header("Content-Type", "application/json")
                .PUT(HttpRequest.BodyPublishers.ofString(body))
                .build());
        assertThat(response.statusCode()).as("PUT %s -> %s", path, response.body()).isEqualTo(expectedStatus);
        return objectMapper.readTree(response.body());
    }

    private JsonNode get(String path, String auth, int expectedStatus) {
        return objectMapper.readTree(getBody(path, auth, expectedStatus));
    }

    private String getBody(String path, String auth, int expectedStatus) {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path))
                .header("Authorization", auth).GET().build());
        assertThat(response.statusCode()).as("GET %s", path).isEqualTo(expectedStatus);
        return response.body();
    }

    private JsonNode post(String path, String body, String auth, int expectedStatus) {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path))
                .header("Authorization", auth)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build());
        assertThat(response.statusCode()).as("POST %s -> %s", path, response.body()).isEqualTo(expectedStatus);
        return objectMapper.readTree(response.body());
    }

    private HttpResponse<String> send(HttpRequest request) {
        try {
            return httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }

    private static String basic(String credentials) {
        return "Basic " + Base64.getEncoder().encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }
}
