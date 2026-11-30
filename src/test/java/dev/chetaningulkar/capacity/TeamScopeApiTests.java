package dev.chetaningulkar.capacity;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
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
 * Team-scoped authorisation.
 *
 * Roles said what a person may do; nothing said what they may do it to, so any planner
 * could rename another department's team or delete its sprints. These cover the boundary
 * in both directions — a scoped user reaching their own team, and being refused somebody
 * else's.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Team-scoped access")
class TeamScopeApiTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();

    private final String adminAuth = basic("admin:admin123");

    @LocalServerPort
    private int port;

    private long ownTeamId;
    private long otherTeamId;
    private String scopedAuth;

    @BeforeEach
    void setUp() {
        ownTeamId = idOf(post("/api/teams", "{\"name\":\"Own %s\"}".formatted(System.nanoTime()), adminAuth, 201));
        otherTeamId = idOf(post("/api/teams", "{\"name\":\"Other %s\"}".formatted(System.nanoTime()), adminAuth, 201));

        String username = "scoped" + System.nanoTime();
        post("/api/users", """
                {"username":"%s","password":"a-strong-password","role":"PLANNER",
                 "allTeams":false,"teamIds":[%d]}
                """.formatted(username, ownTeamId), adminAuth, 201);
        scopedAuth = basic(username + ":a-strong-password");
    }

    @Test
    @DisplayName("a scoped user sees only their own teams in the list")
    void listIsFiltered() {
        JsonNode teams = objectMapper.readTree(get("/api/teams", scopedAuth, 200));

        java.util.List<Long> ids = new java.util.ArrayList<>();
        teams.forEach(team -> ids.add(team.get("id").asLong()));

        assertThat(ids).contains(ownTeamId);
        assertThat(ids).doesNotContain(otherTeamId);
    }

    @Test
    @DisplayName("a scoped user can work in their own team")
    void ownTeamIsReachable() {
        get("/api/teams/%d/members".formatted(ownTeamId), scopedAuth, 200);
        post("/api/teams/%d/members".formatted(ownTeamId),
                "{\"name\":\"Asha\",\"allocationPercent\":1.0}", scopedAuth, 201);
    }

    @Test
    @DisplayName("a scoped user is refused another team, even holding the same role")
    void otherTeamIsRefused() {
        // The role is identical; only the scope differs. This is the whole point.
        get("/api/teams/%d/members".formatted(otherTeamId), scopedAuth, 403);
        post("/api/teams/%d/members".formatted(otherTeamId),
                "{\"name\":\"Intruder\",\"allocationPercent\":1.0}", scopedAuth, 403);
    }

    @Test
    @DisplayName("a scoped user cannot rename or delete a team they cannot reach")
    void cannotMutateAnotherTeam() {
        put("/api/teams/%d".formatted(otherTeamId), "{\"name\":\"Renamed\"}", scopedAuth, 403);
        delete("/api/teams/%d".formatted(otherTeamId), scopedAuth, 403);
    }

    @Test
    @DisplayName("a sprint inherits its team's scope rather than having one of its own")
    void sprintsFollowTheirTeam() {
        long sprintId = idOf(post("/api/teams/%d/sprints".formatted(otherTeamId), """
                {"name":"Theirs","startDate":"2026-04-01","endDate":"2026-04-14",
                 "workingDays":10,"hoursPerDay":8,"focusFactor":1.0}
                """, adminAuth, 201));

        get("/api/sprints/%d/capacity".formatted(sprintId), scopedAuth, 403);
        get("/api/sprints/%d/activities".formatted(sprintId), scopedAuth, 403);
        post("/api/sprints/%d/stories".formatted(sprintId), """
                {"title":"Fictional story","type":"STORY","memberId":null,"storyPoints":3,
                 "complexity":2,"status":"TODO","acceptance":""}
                """, adminAuth, 201);
        get("/api/sprints/%d/stories".formatted(sprintId), scopedAuth, 403);
        get("/api/sprints/%d/risks".formatted(sprintId), scopedAuth, 403);
        get("/api/sprints/%d/burndown".formatted(sprintId), scopedAuth, 403);
        get("/api/sprints/%d/commitments".formatted(sprintId), scopedAuth, 403);
    }

    @Test
    @DisplayName("a scoped planner cannot grant access beyond their own scope")
    void cannotCreateBroaderAccount() {
        post("/api/users", """
                {"username":"broader%s","password":"a-strong-password","role":"PLANNER",
                 "allTeams":true}
                """.formatted(System.nanoTime()), scopedAuth, 403);
        post("/api/users", """
                {"username":"otherteam%s","password":"a-strong-password","role":"PLANNER",
                 "allTeams":false,"teamIds":[%d]}
                """.formatted(System.nanoTime(), otherTeamId), scopedAuth, 403);
    }

    @Test
    @DisplayName("legacy backup endpoints are disabled, including for planners")
    void backupOperationsAreDisabled() {
        get("/api/backup", adminAuth, 403);
        post("/api/backup/restore", "{}", adminAuth, 403);
    }

    @Test
    @DisplayName("an unrestricted user still reaches everything, which is what upgrades relied on")
    void unrestrictedUserIsUnaffected() {
        get("/api/teams/%d/members".formatted(ownTeamId), adminAuth, 200);
        get("/api/teams/%d/members".formatted(otherTeamId), adminAuth, 200);
    }

    @Test
    @DisplayName("refuses to save a restricted user with no teams, which would see nothing")
    void restrictedUserNeedsATeam() {
        String body = post("/api/users", """
                {"username":"empty%s","password":"a-strong-password","role":"VIEWER",
                 "allTeams":false,"teamIds":[]}
                """.formatted(System.nanoTime()), adminAuth, 400);

        assertThat(body).contains("at least one team");
    }

    @Test
    @DisplayName("scope can be widened later without recreating the account")
    void scopeCanBeChanged() {
        JsonNode users = objectMapper.readTree(get("/api/users", adminAuth, 200));
        long scopedId = -1;
        for (JsonNode user : users) {
            if (!user.get("allTeams").asBoolean()) {
                scopedId = user.get("id").asLong();
            }
        }
        assertThat(scopedId).isPositive();

        put("/api/users/%d".formatted(scopedId), "{\"allTeams\":true}", adminAuth, 200);

        // Resolved from the database on each check, so it applies at once rather than
        // waiting for a token to expire.
        get("/api/teams/%d/members".formatted(otherTeamId), scopedAuth, 200);
    }

    // ---------- helpers ----------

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
        return "Basic " + Base64.getEncoder().encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }
}
