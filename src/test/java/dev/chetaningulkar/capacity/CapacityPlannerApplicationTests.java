package dev.chetaningulkar.capacity;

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

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class CapacityPlannerApplicationTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();

    private final ObjectMapper objectMapper = new ObjectMapper();

    private final String authHeader = "Basic " + Base64.getEncoder()
            .encodeToString("admin:admin123".getBytes(StandardCharsets.UTF_8));

    private final String viewerAuthHeader = "Basic " + Base64.getEncoder()
            .encodeToString("viewer:viewer123".getBytes(StandardCharsets.UTF_8));

    @LocalServerPort
    private int port;

    @Test
    void contextLoads() {
    }

    @Test
    void calculatesCapacityWithFocusFactorAndReductions() throws Exception {
        long teamId = readId(postJson("/api/teams", """
                {"name":"Platform Team"}
                """));

        long memberId = readId(postJson("/api/teams/%d/members".formatted(teamId), """
                {"name":"Asha","allocationPercent":1.0}
                """));

        long sprintId = readId(postJson("/api/teams/%d/sprints".formatted(teamId), """
                {
                  "name":"Sprint 1",
                  "startDate":"2026-04-01",
                  "endDate":"2026-04-14",
                  "workingDays":10,
                  "hoursPerDay":8,
                  "focusFactor":0.85
                }
                """));

        postJson("/api/sprints/%d/leaves".formatted(sprintId), """
                {"memberId":%d,"hours":8,"date":"2026-04-02"}
                """.formatted(memberId));

        postJson("/api/sprints/%d/trainings".formatted(sprintId), """
                {"memberId":%d,"hours":4,"date":"2026-04-03"}
                """.formatted(memberId));

        postJson("/api/sprints/%d/ceremonies".formatted(sprintId), """
                {"name":"Sprint ceremonies","hoursPerMember":6}
                """
        );

        String response = getJson("/api/sprints/%d/capacity".formatted(sprintId));

        JsonNode json = objectMapper.readTree(response);
        assertThat(json.get("totalGrossHours").asDouble()).isEqualTo(80.0);
        assertThat(json.get("totalNetHours").asDouble()).isEqualTo(62.0);
        assertThat(json.get("totalEffectiveHours").asDouble()).isEqualTo(52.7);
    }

    @Test
    void rejectsSprintWithEndDateBeforeStartDate() throws Exception {
        long teamId = readId(postJson("/api/teams", """
                {"name":"Validation Team"}
                """));

        postJsonExpectStatus("/api/teams/%d/sprints".formatted(teamId), """
                {
                  "name":"Invalid Sprint",
                  "startDate":"2026-05-20",
                  "endDate":"2026-05-10",
                  "workingDays":10,
                  "hoursPerDay":8,
                  "focusFactor":0.85
                }
                """, authHeader, 400);
    }

    @Test
    void preventsViewerFromWriteOperations() throws Exception {
        postJsonExpectStatus("/api/teams", """
                {"name":"Viewer Should Not Create"}
                """, viewerAuthHeader, 403);
    }

    @Test
    void deletesMemberEvenWhenActivitiesExist() throws Exception {
        long teamId = readId(postJson("/api/teams", """
                {"name":"Deletion Team"}
                """));
        long memberId = readId(postJson("/api/teams/%d/members".formatted(teamId), """
                {"name":"Member","allocationPercent":1.0}
                """));
        long sprintId = readId(postJson("/api/teams/%d/sprints".formatted(teamId), """
                {
                  "name":"Sprint",
                  "startDate":"2026-04-01",
                  "endDate":"2026-04-14",
                  "workingDays":10,
                  "hoursPerDay":8,
                  "focusFactor":0.85
                }
                """));

        postJson("/api/sprints/%d/leaves".formatted(sprintId), """
                {"memberId":%d,"hours":8,"date":"2026-04-02"}
                """.formatted(memberId));

        deleteExpectSuccess("/api/members/%d".formatted(memberId));
    }

    @Test
    void rejectsActivityWithoutDate() throws Exception {
        long teamId = readId(postJson("/api/teams", """
                {"name":"Missing Date Team"}
                """));
        long memberId = readId(postJson("/api/teams/%d/members".formatted(teamId), """
                {"name":"Nina","allocationPercent":1.0}
                """));
        long sprintId = readId(postJson("/api/teams/%d/sprints".formatted(teamId), """
                {
                  "name":"Sprint Missing Date",
                  "startDate":"2026-04-01",
                  "endDate":"2026-04-14",
                  "workingDays":10,
                  "hoursPerDay":8,
                  "focusFactor":0.85
                }
                """));

        postJsonExpectStatus("/api/sprints/%d/leaves".formatted(sprintId), """
                {"memberId":%d,"hours":8}
                """.formatted(memberId), authHeader, 400);
    }

    @Test
    void rejectsActivityOutsideSprintRange() throws Exception {
        long teamId = readId(postJson("/api/teams", """
                {"name":"Outside Range Team"}
                """));
        long memberId = readId(postJson("/api/teams/%d/members".formatted(teamId), """
                {"name":"Ravi","allocationPercent":1.0}
                """));
        long sprintId = readId(postJson("/api/teams/%d/sprints".formatted(teamId), """
                {
                  "name":"Sprint Outside Range",
                  "startDate":"2026-04-01",
                  "endDate":"2026-04-14",
                  "workingDays":10,
                  "hoursPerDay":8,
                  "focusFactor":0.85
                }
                """));

        postJsonExpectStatus("/api/sprints/%d/trainings".formatted(sprintId), """
                {"memberId":%d,"hours":4,"date":"2026-04-20"}
                """.formatted(memberId), authHeader, 400);
    }

    @Test
    void rejectsWeekendActivityDate() throws Exception {
        long teamId = readId(postJson("/api/teams", """
                {"name":"Weekend Team"}
                """));
        long memberId = readId(postJson("/api/teams/%d/members".formatted(teamId), """
                {"name":"Sara","allocationPercent":1.0}
                """));
        long sprintId = readId(postJson("/api/teams/%d/sprints".formatted(teamId), """
                {
                  "name":"Sprint Weekend",
                  "startDate":"2026-04-01",
                  "endDate":"2026-04-14",
                  "workingDays":10,
                  "hoursPerDay":8,
                  "focusFactor":0.85
                }
                """));

        postJsonExpectStatus("/api/sprints/%d/leaves".formatted(sprintId), """
                {"memberId":%d,"hours":8,"date":"2026-04-04"}
                """.formatted(memberId), authHeader, 400);
    }

    @Test
    void returnsLeaveReportRowsByDate() throws Exception {
        long teamId = readId(postJson("/api/teams", """
                {"name":"Leaves Report Team"}
                """));
        long memberId = readId(postJson("/api/teams/%d/members".formatted(teamId), """
                {"name":"Ari","allocationPercent":1.0}
                """));
        long sprintId = readId(postJson("/api/teams/%d/sprints".formatted(teamId), """
                {
                  "name":"Sprint Report",
                  "startDate":"2026-04-01",
                  "endDate":"2026-04-14",
                  "workingDays":10,
                  "hoursPerDay":8,
                  "focusFactor":0.85
                }
                """));

        postJson("/api/sprints/%d/leaves".formatted(sprintId), """
                {"memberId":%d,"hours":6,"date":"2026-04-03"}
                """.formatted(memberId));

        JsonNode rows = objectMapper.readTree(getJson("/api/reports/leaves?date=2026-04-03"));
        assertThat(rows).isNotEmpty();
        assertThat(rows.get(0).get("teamName").asText()).isEqualTo("Leaves Report Team");
        assertThat(rows.get(0).get("memberName").asText()).isEqualTo("Ari");
        assertThat(rows.get(0).get("date").asText()).isEqualTo("2026-04-03");
    }

    @Test
    void listsSprintActivitiesWithDateWhenProvided() throws Exception {
        long teamId = readId(postJson("/api/teams", """
                {"name":"Activity Team"}
                """));
        long memberId = readId(postJson("/api/teams/%d/members".formatted(teamId), """
                {"name":"Maya","allocationPercent":1.0}
                """));
        long sprintId = readId(postJson("/api/teams/%d/sprints".formatted(teamId), """
                {
                  "name":"Sprint Activity",
                  "startDate":"2026-04-01",
                  "endDate":"2026-04-14",
                  "workingDays":10,
                  "hoursPerDay":8,
                  "focusFactor":0.85
                }
                """));

        postJson("/api/sprints/%d/leaves".formatted(sprintId), """
                {"memberId":%d,"hours":8,"date":"2026-04-03"}
                """.formatted(memberId));

        JsonNode list = objectMapper.readTree(getJson("/api/sprints/%d/activities".formatted(sprintId)));
        assertThat(list).hasSize(1);
        assertThat(list.get(0).get("type").asText()).isEqualTo("LEAVE");
        assertThat(list.get(0).get("activityDate").asText()).isEqualTo("2026-04-03");
    }

    private long readId(String json) {
        return objectMapper.readTree(json).get("id").asLong();
    }

    /**
     * A successful POST, whichever 2xx the endpoint uses.
     *
     * Creation endpoints answer 201 and command endpoints answer 200 (defect D6). This
     * helper is used for both, and pinning either exact code here would fail every test
     * that happens to call the other kind — which says nothing about the behaviour under
     * test. The tests that care about the code assert it directly.
     */
    private String postJson(String path, String json) throws IOException, InterruptedException {
        HttpResponse<String> response = post(path, json, authHeader);
        assertThat(response.statusCode())
                .as("POST %s -> %s", path, response.body())
                .isBetween(200, 201);
        return response.body();
    }

    private String postJsonExpectStatus(String path, String json, String authorizationHeader, int expectedStatus)
            throws IOException, InterruptedException {
        HttpResponse<String> response = post(path, json, authorizationHeader);
        assertThat(response.statusCode()).isEqualTo(expectedStatus);
        return response.body();
    }

    private HttpResponse<String> post(String path, String json, String authorizationHeader)
            throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(baseUri(path))
                .header("Content-Type", "application/json")
                .header("Authorization", authorizationHeader)
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build();
        return httpClient.send(request, HttpResponse.BodyHandlers.ofString());
    }

    private void deleteExpectSuccess(String path) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(baseUri(path))
                .header("Authorization", authHeader)
                .DELETE()
                .build();
        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);
    }

    private String getJson(String path) throws IOException, InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(baseUri(path))
                .header("Accept", "application/json")
                .header("Authorization", authHeader)
                .GET()
                .build();
        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);
        return response.body();
    }

    private URI baseUri(String path) {
        return URI.create("http://localhost:" + port + path);
    }

}
