package dev.chetaningulkar.capacity;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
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
 * Covers the risk register and retrospective actions, including the RFC 7807 error
 * contract and role-based access rules.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Sprint governance API")
class SprintGovernanceApiTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();

    private final String plannerAuth = basic("admin:admin123");
    private final String viewerAuth = basic("viewer:viewer123");

    @LocalServerPort
    private int port;

    private long sprintId;

    @BeforeEach
    void createSprint() throws Exception {
        long teamId = idOf(post("/api/teams", """
                {"name":"Governance Team %s"}
                """.formatted(System.nanoTime()), plannerAuth, 201));

        sprintId = idOf(post("/api/teams/%d/sprints".formatted(teamId), """
                {
                  "name":"Sprint 1",
                  "startDate":"2026-04-01",
                  "endDate":"2026-04-14",
                  "workingDays":10,
                  "hoursPerDay":8,
                  "focusFactor":0.85
                }
                """, plannerAuth, 201));
    }

    @Test
    @DisplayName("computes risk score and level from impact × probability")
    void createsRiskWithDerivedScore() throws Exception {
        String body = post("/api/sprints/%d/risks".formatted(sprintId), """
                {"description":"Key dev on leave","impact":"HIGH","probability":"MEDIUM"}
                """, plannerAuth, 201);

        JsonNode risk = objectMapper.readTree(body);
        assertThat(risk.get("description").asText()).isEqualTo("Key dev on leave");
        // HIGH(3) × MEDIUM(2) = 6, which buckets to HIGH.
        assertThat(risk.get("score").asInt()).isEqualTo(6);
        assertThat(risk.get("level").asText()).isEqualTo("HIGH");
    }

    @Test
    @DisplayName("buckets a low-scoring risk as LOW")
    void computesLowRiskLevel() throws Exception {
        String body = post("/api/sprints/%d/risks".formatted(sprintId), """
                {"description":"Minor tooling flakiness","impact":"LOW","probability":"LOW"}
                """, plannerAuth, 201);

        JsonNode risk = objectMapper.readTree(body);
        assertThat(risk.get("score").asInt()).isEqualTo(1);
        assertThat(risk.get("level").asText()).isEqualTo("LOW");
    }

    @Test
    @DisplayName("lists risks for a sprint")
    void listsRisks() throws Exception {
        post("/api/sprints/%d/risks".formatted(sprintId), """
                {"description":"Third-party API unstable","impact":"MEDIUM","probability":"HIGH"}
                """, plannerAuth, 201);

        JsonNode risks = objectMapper.readTree(get("/api/sprints/%d/risks".formatted(sprintId), plannerAuth, 200));
        assertThat(risks).hasSize(1);
        assertThat(risks.get(0).get("sprintId").asLong()).isEqualTo(sprintId);
    }

    @Test
    @DisplayName("deletes a risk")
    void deletesRisk() throws Exception {
        long riskId = idOf(post("/api/sprints/%d/risks".formatted(sprintId), """
                {"description":"Temporary","impact":"LOW","probability":"LOW"}
                """, plannerAuth, 201));

        delete("/api/risks/%d".formatted(riskId), plannerAuth, 204);

        JsonNode risks = objectMapper.readTree(get("/api/sprints/%d/risks".formatted(sprintId), plannerAuth, 200));
        assertThat(risks).isEmpty();
    }

    @Test
    @DisplayName("creates and toggles a retro action")
    void createsAndUpdatesRetroAction() throws Exception {
        String created = post("/api/sprints/%d/retro-actions".formatted(sprintId), """
                {"item":"Improve PR review SLA","category":"improve","owner":"@alice"}
                """, plannerAuth, 201);

        JsonNode action = objectMapper.readTree(created);
        assertThat(action.get("done").asBoolean()).isFalse();

        String updated = put("/api/retro-actions/%d".formatted(action.get("id").asLong()), """
                {"item":"Improve PR review SLA","category":"improve","owner":"@alice","done":true}
                """, plannerAuth, 200);

        assertThat(objectMapper.readTree(updated).get("done").asBoolean()).isTrue();
    }

    @Test
    @DisplayName("defaults a retro action owner to Unassigned")
    void defaultsRetroActionOwner() throws Exception {
        String body = post("/api/sprints/%d/retro-actions".formatted(sprintId), """
                {"item":"Document the release process"}
                """, plannerAuth, 201);

        assertThat(objectMapper.readTree(body).get("owner").asText()).isEqualTo("Unassigned");
    }

    @Test
    @DisplayName("returns a ProblemDetail with field errors when validation fails")
    void returnsProblemDetailOnValidationFailure() throws Exception {
        String body = post("/api/sprints/%d/risks".formatted(sprintId), """
                {"description":"","impact":"HIGH","probability":"LOW"}
                """, plannerAuth, 400);

        JsonNode problem = objectMapper.readTree(body);
        assertThat(problem.get("title").asText()).isEqualTo("Validation failed");
        assertThat(problem.get("status").asInt()).isEqualTo(400);
        assertThat(problem.get("errors").get("description").asText()).isNotBlank();
    }

    @Test
    @DisplayName("returns 404 ProblemDetail for an unknown sprint")
    void returnsNotFoundForUnknownSprint() throws Exception {
        String body = get("/api/sprints/999999/risks", plannerAuth, 404);

        JsonNode problem = objectMapper.readTree(body);
        assertThat(problem.get("status").asInt()).isEqualTo(404);
        assertThat(problem.get("detail").asText()).contains("999999");
    }

    @Test
    @DisplayName("allows VIEWER to read but not write")
    void enforcesRoleBasedAccess() throws Exception {
        get("/api/sprints/%d/risks".formatted(sprintId), viewerAuth, 200);

        post("/api/sprints/%d/risks".formatted(sprintId), """
                {"description":"Should be rejected","impact":"LOW","probability":"LOW"}
                """, viewerAuth, 403);
    }

    @Test
    @DisplayName("removes risks and retro actions when the sprint is deleted")
    void cascadesDeleteFromSprint() throws Exception {
        post("/api/sprints/%d/risks".formatted(sprintId), """
                {"description":"Will be cascaded","impact":"LOW","probability":"LOW"}
                """, plannerAuth, 201);
        post("/api/sprints/%d/retro-actions".formatted(sprintId), """
                {"item":"Will be cascaded"}
                """, plannerAuth, 201);

        delete("/api/sprints/%d".formatted(sprintId), plannerAuth, 200);

        // The sprint is gone, so its governance data must be unreachable too.
        get("/api/sprints/%d/risks".formatted(sprintId), plannerAuth, 404);
    }

    // ---------------- helpers ----------------

    private static String basic(String credentials) {
        return "Basic " + Base64.getEncoder().encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }

    private long idOf(String json) {
        return objectMapper.readTree(json).get("id").asLong();
    }

    private String post(String path, String json, String auth, int expectedStatus)
            throws IOException, InterruptedException {
        return send(HttpRequest.newBuilder(uri(path))
                .header("Content-Type", "application/json")
                .header("Authorization", auth)
                .POST(HttpRequest.BodyPublishers.ofString(json)), expectedStatus);
    }

    private String put(String path, String json, String auth, int expectedStatus)
            throws IOException, InterruptedException {
        return send(HttpRequest.newBuilder(uri(path))
                .header("Content-Type", "application/json")
                .header("Authorization", auth)
                .PUT(HttpRequest.BodyPublishers.ofString(json)), expectedStatus);
    }

    private String get(String path, String auth, int expectedStatus)
            throws IOException, InterruptedException {
        return send(HttpRequest.newBuilder(uri(path))
                .header("Accept", "application/json")
                .header("Authorization", auth)
                .GET(), expectedStatus);
    }

    private void delete(String path, String auth, int expectedStatus)
            throws IOException, InterruptedException {
        send(HttpRequest.newBuilder(uri(path)).header("Authorization", auth).DELETE(), expectedStatus);
    }

    private String send(HttpRequest.Builder builder, int expectedStatus)
            throws IOException, InterruptedException {
        HttpResponse<String> response = httpClient.send(builder.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode())
                .as("unexpected status for %s", builder.build().uri())
                .isEqualTo(expectedStatus);
        return response.body();
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}

