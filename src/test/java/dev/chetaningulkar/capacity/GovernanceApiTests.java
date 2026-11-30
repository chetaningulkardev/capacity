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
 * Real accounts, a real audit trail and governance controls.
 *
 * Each of these replaces something that only existed in the browser: two hardcoded
 * logins and a {@code localStorage} log the audited person could clear.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Governance API")
class GovernanceApiTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();

    private final String plannerAuth = basic("admin:admin123");
    private final String viewerAuth = basic("viewer:viewer123");

    @LocalServerPort
    private int port;

    @Nested
    @DisplayName("user accounts")
    class Users {

        @Test
        @DisplayName("the configured accounts are seeded into the database, not held in memory")
        void seedsConfiguredAccounts() {
            JsonNode users = objectMapper.readTree(get("/api/users", plannerAuth, 200));

            assertThat(users).isNotEmpty();
            assertThat(names(users)).contains("admin", "viewer");
        }

        @Test
        @DisplayName("a new account can sign in immediately, with no redeploy")
        void createdUserCanAuthenticate() {
            String username = "planner" + System.nanoTime();
            post("/api/users", """
                    {"username":"%s","password":"a-strong-password","role":"PLANNER"}
                    """.formatted(username), plannerAuth, 201);

            get("/api/teams", basic(username + ":a-strong-password"), 200);
        }

        @Test
        @DisplayName("rejects a duplicate username with 409 rather than a database error")
        void rejectsDuplicate() {
            String username = "dup" + System.nanoTime();
            String body = """
                    {"username":"%s","password":"a-strong-password","role":"VIEWER"}
                    """.formatted(username);

            post("/api/users", body, plannerAuth, 201);
            post("/api/users", body, plannerAuth, 409);
        }

        @Test
        @DisplayName("rejects a password too short to be worth hashing")
        void rejectsWeakPassword() {
            post("/api/users", """
                    {"username":"weak%s","password":"short","role":"VIEWER"}
                    """.formatted(System.nanoTime()), plannerAuth, 400);
        }

        @Test
        @DisplayName("a disabled account can no longer sign in")
        void disablingRevokesAccess() {
            String username = "temp" + System.nanoTime();
            long id = idOf(post("/api/users", """
                    {"username":"%s","password":"a-strong-password","role":"VIEWER"}
                    """.formatted(username), plannerAuth, 201));

            get("/api/teams", basic(username + ":a-strong-password"), 200);
            put("/api/users/%d".formatted(id), """
                    {"enabled":false}
                    """, plannerAuth, 200);

            get("/api/teams", basic(username + ":a-strong-password"), 401);
        }

        @Test
        @DisplayName("a user changes their own password only by proving they know the current one")
        void selfServicePasswordChange() {
            String username = "self" + System.nanoTime();
            post("/api/users", """
                    {"username":"%s","password":"first-password","role":"VIEWER"}
                    """.formatted(username), plannerAuth, 201);
            String auth = basic(username + ":first-password");

            post("/api/users/me/password", """
                    {"currentPassword":"wrong-password","newPassword":"second-password"}
                    """, auth, 400);

            post("/api/users/me/password", """
                    {"currentPassword":"first-password","newPassword":"second-password"}
                    """, auth, 200);

            get("/api/teams", basic(username + ":second-password"), 200);
        }

        @Test
        @DisplayName("never returns a password hash")
        void hidesPasswordHash() {
            assertThat(get("/api/users", plannerAuth, 200)).doesNotContain("passwordHash", "$2a$");
        }

        @Test
        @DisplayName("account administration is closed to viewers in both directions")
        void viewersCannotAdminister() {
            get("/api/users", viewerAuth, 403);
            post("/api/users", """
                    {"username":"nope","password":"a-strong-password","role":"PLANNER"}
                    """, viewerAuth, 403);
        }

        private java.util.List<String> names(JsonNode users) {
            return java.util.stream.StreamSupport.stream(users.spliterator(), false)
                    .map(user -> user.get("username").asText())
                    .toList();
        }
    }

    @Nested
    @DisplayName("audit trail")
    class Audit {

        @Test
        @DisplayName("records a write against the user who made it")
        void recordsWrites() {
            String teamName = "Audited %s".formatted(System.nanoTime());
            post("/api/teams", """
                    {"name":"%s"}
                    """.formatted(teamName), plannerAuth, 201);

            JsonNode events = objectMapper.readTree(
                    get("/api/audit-events?size=50", plannerAuth, 200)).get("content");

            JsonNode created = java.util.stream.StreamSupport.stream(events.spliterator(), false)
                    .filter(event -> "TEAM_CREATED".equals(event.get("action").asText()))
                    .filter(event -> event.get("details").asText().contains(teamName))
                    .findFirst()
                    .orElseThrow(() -> new AssertionError("No TEAM_CREATED event for " + teamName));

            assertThat(created.get("username").asText()).isEqualTo("admin");
            assertThat(created.get("entityType").asText()).isEqualTo("Team");
            assertThat(created.get("occurredAt").isNull()).isFalse();
        }

        @Test
        @DisplayName("offers no way to delete or edit an entry")
        void isAppendOnly() {
            JsonNode events = objectMapper.readTree(
                    get("/api/audit-events?size=1", plannerAuth, 200)).get("content");
            long id = events.get(0).get("id").asLong();

            // There is no route at all, which is a stronger guarantee than a 405 on a
            // route that exists but declines the verb.
            delete("/api/audit-events/%d".formatted(id), plannerAuth, 404);
        }

        @Test
        @DisplayName("caps the page size so one request cannot ask for the whole trail")
        void capsPageSize() {
            JsonNode page = objectMapper.readTree(get("/api/audit-events?size=100000", plannerAuth, 200));

            assertThat(page.get("size").asInt()).isLessThanOrEqualTo(200);
        }

        @Test
        @DisplayName("is closed to viewers")
        void viewersCannotRead() {
            get("/api/audit-events", viewerAuth, 403);
        }
    }

    @Nested
    @DisplayName("backup and restore")
    class Backup {

        @Test
        @DisplayName("is unavailable to planners while restore is not tenant-safe")
        void plannerCannotExportOrRestore() {
            get("/api/backup", plannerAuth, 403);
            post("/api/backup/restore", "{}", plannerAuth, 403);
        }

        @Test
        @DisplayName("is unavailable to viewers as well")
        void viewerCannotExportOrRestore() {
            get("/api/backup", viewerAuth, 403);
            post("/api/backup/restore", "{}", viewerAuth, 403);
        }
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
        return "Basic " + Base64.getEncoder()
                .encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }
}
