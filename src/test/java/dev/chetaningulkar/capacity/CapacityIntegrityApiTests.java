package dev.chetaningulkar.capacity;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Covers the rules that keep a capacity number honest, and the status codes a client
 * needs to tell its own mistake apart from a server fault.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class CapacityIntegrityApiTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final String auth = "Basic " + Base64.getEncoder()
            .encodeToString("admin:admin123".getBytes(StandardCharsets.UTF_8));

    @LocalServerPort
    private int port;

    @Nested
    @DisplayName("client mistakes are answered with 4xx, never 500")
    class ClientErrors {

        @Test
        @DisplayName("an unknown enum value is a bad request, not a server fault")
        void unknownEnumValue() throws Exception {
            long sprintId = sprint(team("Enum Team"));
            JsonNode problem = objectMapper.readTree(post("/api/sprints/%d/stories".formatted(sprintId), """
                    {"title":"Bad type","type":"NOT_A_TYPE","storyPoints":3,"complexity":2,"status":"TODO"}
                    """, 400));
            assertThat(problem.get("status").asInt()).isEqualTo(400);
        }

        @Test
        @DisplayName("a malformed body is a bad request")
        void malformedBody() throws Exception {
            post("/api/teams", "{\"name\":", 400);
        }

        @Test
        @DisplayName("a non-numeric path variable is a bad request")
        void nonNumericPathVariable() throws Exception {
            HttpResponse<String> response = send(HttpRequest.newBuilder(uri("/api/sprints/not-a-number/capacity"))
                    .header("Authorization", auth)
                    .GET());
            assertThat(response.statusCode()).isEqualTo(400);
        }

        @Test
        @DisplayName("an unsupported method is 405")
        void unsupportedMethod() throws Exception {
            HttpResponse<String> response = send(HttpRequest.newBuilder(uri("/api/teams"))
                    .header("Authorization", auth)
                    .header("Content-Type", "application/json")
                    .PUT(HttpRequest.BodyPublishers.ofString("{\"name\":\"x\"}")));
            assertThat(response.statusCode()).isEqualTo(405);
        }

        @Test
        @DisplayName("an over-length name is a bad request, not a conflict")
        void overLengthName() throws Exception {
            post("/api/teams", "{\"name\":\"%s\"}".formatted("x".repeat(300)), 400);
        }

        @Test
        @DisplayName("ceremonies of a sprint that does not exist are 404, not an empty list")
        void ceremoniesOfMissingSprint() throws Exception {
            HttpResponse<String> response = send(HttpRequest.newBuilder(uri("/api/sprints/999999/ceremonies"))
                    .header("Authorization", auth)
                    .GET());
            assertThat(response.statusCode()).isEqualTo(404);
        }
    }

    @Nested
    @DisplayName("a day is never deducted twice")
    class DoubleCounting {

        @Test
        @DisplayName("leave is refused on a public holiday, which capacity already deducts")
        void leaveOnHolidayIsRefused() throws Exception {
            long teamId = team("Holiday Clash Team");
            long memberId = member(teamId, "Nia");
            long sprintId = sprint(teamId);
            post("/api/teams/%d/holidays".formatted(teamId), """
                    {"date":"2026-04-08","name":"Spring Holiday"}
                    """, 201);

            JsonNode problem = objectMapper.readTree(post("/api/sprints/%d/leaves".formatted(sprintId), """
                    {"memberId":%d,"hours":8,"date":"2026-04-08"}
                    """.formatted(memberId), 400));
            assertThat(problem.get("detail").asText()).contains("public holiday");
        }

        @Test
        @DisplayName("a holiday is refused on a day that already has leave logged")
        void holidayOnLoggedLeaveIsRefused() throws Exception {
            long teamId = team("Reverse Clash Team");
            long memberId = member(teamId, "Omar");
            long sprintId = sprint(teamId);
            post("/api/sprints/%d/leaves".formatted(sprintId), """
                    {"memberId":%d,"hours":8,"date":"2026-04-08"}
                    """.formatted(memberId), 200);

            post("/api/teams/%d/holidays".formatted(teamId), """
                    {"date":"2026-04-08","name":"Late Holiday"}
                    """, 409);
        }

        @Test
        @DisplayName("a member cannot lose more hours in a day than the sprint plans for one")
        void dailyHoursAreCapped() throws Exception {
            long teamId = team("Daily Cap Team");
            long memberId = member(teamId, "Priya");
            long sprintId = sprint(teamId);
            post("/api/sprints/%d/leaves".formatted(sprintId), """
                    {"memberId":%d,"hours":6,"date":"2026-04-09"}
                    """.formatted(memberId), 200);

            JsonNode problem = objectMapper.readTree(post("/api/sprints/%d/trainings".formatted(sprintId), """
                    {"memberId":%d,"hours":4,"date":"2026-04-09"}
                    """.formatted(memberId), 400));
            assertThat(problem.get("detail").asText()).contains("cannot exceed");

            JsonNode capacity = objectMapper.readTree(get("/api/sprints/%d/capacity".formatted(sprintId)));
            assertThat(capacity.get("memberCapacities").get(0).get("leaveHours").asDouble()).isEqualTo(6.0);
            assertThat(capacity.get("memberCapacities").get(0).get("trainingHours").asDouble()).isZero();
        }

        @Test
        @DisplayName("the daily cap holds across two sprints whose windows overlap")
        void dailyCapSpansOverlappingSprints() throws Exception {
            long teamId = team("Overlap Team");
            long memberId = member(teamId, "Ivo");
            long first = sprint(teamId);
            long second = id(post("/api/teams/%d/sprints".formatted(teamId), """
                    {
                      "name":"Overlapping Sprint",
                      "startDate":"2026-04-08",
                      "endDate":"2026-04-21",
                      "workingDays":10,
                      "hoursPerDay":8,
                      "focusFactor":0.85
                    }
                    """, 201));

            post("/api/sprints/%d/leaves".formatted(first), """
                    {"memberId":%d,"hours":8,"date":"2026-04-09"}
                    """.formatted(memberId), 200);

            // The same person cannot also be away for the same day under the other sprint.
            post("/api/sprints/%d/leaves".formatted(second), """
                    {"memberId":%d,"hours":8,"date":"2026-04-09"}
                    """.formatted(memberId), 400);
        }
    }

    @Nested
    @DisplayName("moving a sprint keeps its logged activities valid")
    class SprintWindow {

        @Test
        @DisplayName("a window that would strand logged leave is refused")
        void strandingLeaveIsRefused() throws Exception {
            long teamId = team("Window Team");
            long memberId = member(teamId, "Sam");
            long sprintId = sprint(teamId);
            post("/api/sprints/%d/leaves".formatted(sprintId), """
                    {"memberId":%d,"hours":8,"date":"2026-04-02"}
                    """.formatted(memberId), 200);

            JsonNode problem = objectMapper.readTree(put("/api/sprints/%d".formatted(sprintId), """
                    {
                      "name":"Sprint Moved",
                      "startDate":"2026-04-06",
                      "endDate":"2026-04-17",
                      "workingDays":10,
                      "hoursPerDay":8,
                      "focusFactor":0.85
                    }
                    """, 409));
            assertThat(problem.get("detail").asText()).contains("2026-04-02");
        }

        @Test
        @DisplayName("a window that still contains every activity is accepted")
        void containingWindowIsAccepted() throws Exception {
            long teamId = team("Window Ok Team");
            long memberId = member(teamId, "Lena");
            long sprintId = sprint(teamId);
            post("/api/sprints/%d/leaves".formatted(sprintId), """
                    {"memberId":%d,"hours":8,"date":"2026-04-08"}
                    """.formatted(memberId), 200);

            put("/api/sprints/%d".formatted(sprintId), """
                    {
                      "name":"Sprint Widened",
                      "startDate":"2026-04-01",
                      "endDate":"2026-04-17",
                      "workingDays":12,
                      "hoursPerDay":8,
                      "focusFactor":0.85
                    }
                    """, 200);
        }
    }

    @Nested
    @DisplayName("reported totals")
    class Totals {

        @Test
        @DisplayName("equal the sum of the member rows a planner can see")
        void totalsMatchTheDisplayedRows() throws Exception {
            long teamId = team("Totals Team");
            member(teamId, "One", 0.33);
            member(teamId, "Two", 0.33);
            member(teamId, "Three", 0.33);
            long sprintId = sprint(teamId);

            JsonNode capacity = objectMapper.readTree(get("/api/sprints/%d/capacity".formatted(sprintId)));
            double rowSum = 0.0;
            for (JsonNode member : capacity.get("memberCapacities")) {
                rowSum += member.get("netHours").asDouble();
            }
            assertThat(capacity.get("totalNetHours").asDouble()).isEqualTo(Math.round(rowSum * 100.0) / 100.0);
        }
    }

    // ---------------- fixtures ----------------

    private long team(String name) throws Exception {
        return id(post("/api/teams", "{\"name\":\"%s\"}".formatted(name), 201));
    }

    private long member(long teamId, String name) throws Exception {
        return member(teamId, name, 1.0);
    }

    private long member(long teamId, String name, double allocation) throws Exception {
        return id(post("/api/teams/%d/members".formatted(teamId), """
                {"name":"%s","allocationPercent":%s}
                """.formatted(name, allocation), 201));
    }

    private long sprint(long teamId) throws Exception {
        return id(post("/api/teams/%d/sprints".formatted(teamId), """
                {
                  "name":"Integrity Sprint",
                  "startDate":"2026-04-01",
                  "endDate":"2026-04-14",
                  "workingDays":10,
                  "hoursPerDay":8,
                  "focusFactor":0.85
                }
                """, 201));
    }

    private long id(String json) {
        return objectMapper.readTree(json).get("id").asLong();
    }

    private String post(String path, String json, int expectedStatus) throws Exception {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path))
                .header("Content-Type", "application/json")
                .header("Authorization", auth)
                .POST(HttpRequest.BodyPublishers.ofString(json)));
        assertThat(response.statusCode()).isEqualTo(expectedStatus);
        return response.body();
    }

    private String put(String path, String json, int expectedStatus) throws Exception {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path))
                .header("Content-Type", "application/json")
                .header("Authorization", auth)
                .PUT(HttpRequest.BodyPublishers.ofString(json)));
        assertThat(response.statusCode()).isEqualTo(expectedStatus);
        return response.body();
    }

    private String get(String path) throws Exception {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path))
                .header("Accept", "application/json")
                .header("Authorization", auth)
                .GET());
        assertThat(response.statusCode()).isEqualTo(200);
        return response.body();
    }

    private HttpResponse<String> send(HttpRequest.Builder builder) throws IOException, InterruptedException {
        return httpClient.send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}
