package dev.chetaningulkar.capacity;

import dev.chetaningulkar.capacity.persistence.entity.TeamEntity;
import dev.chetaningulkar.capacity.persistence.entity.UserEntity;
import dev.chetaningulkar.capacity.persistence.entity.WorkspaceEntity;
import dev.chetaningulkar.capacity.model.UserRole;
import dev.chetaningulkar.capacity.persistence.repository.TeamRepository;
import dev.chetaningulkar.capacity.persistence.repository.UserRepository;
import dev.chetaningulkar.capacity.persistence.repository.WorkspaceRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.security.crypto.password.PasswordEncoder;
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
 * Story 7.10 — the tenant boundary.
 *
 * This is the highest-consequence test in the repository. Every other failure in this
 * application is a wrong number or a broken page; a failure here is one customer reading
 * another customer's data, which cannot be walked back once it has happened.
 *
 * The scenario is deliberately the worst case: **Beta's user is an unrestricted planner**.
 * `allTeams` is true, they hold every permission the application grants, and they still
 * must not see Alpha. That is the distinction the whole story rests on — `allTeams` means
 * "every team in my workspace", never "every team" — and it is the one that a
 * naive implementation gets wrong, because the existing scoping code already had a branch
 * that short-circuits on `allTeams`.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Workspace isolation")
class WorkspaceIsolationTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @LocalServerPort
    private int port;

    @Autowired
    private WorkspaceRepository workspaceRepository;
    @Autowired
    private TeamRepository teamRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private String alphaAuth;
    private String betaAuth;
    private long alphaTeamId;
    private long betaTeamId;

    /**
     * Two tenants, built directly through the repositories.
     *
     * The API cannot create a second workspace — deliberately, since a request that could
     * name a workspace would be the leak itself — so the fixture is assembled underneath
     * it. That is the only place in this suite where that is the right thing to do.
     */
    @BeforeEach
    void setUp() {
        String stamp = String.valueOf(System.nanoTime());

        WorkspaceEntity alpha = workspace("Alpha " + stamp, "alpha-" + stamp);
        WorkspaceEntity beta = workspace("Beta " + stamp, "beta-" + stamp);

        alphaTeamId = team(alpha, "Alpha Squad " + stamp).getId();
        betaTeamId = team(beta, "Beta Squad " + stamp).getId();

        // Both are unrestricted planners inside their own workspace. If tenancy were
        // enforced only through the per-user team scope, both would see everything.
        user(alpha, "alpha-admin-" + stamp, "alpha-password-1");
        user(beta, "beta-admin-" + stamp, "beta-password-1");

        alphaAuth = basic("alpha-admin-" + stamp + ":alpha-password-1");
        betaAuth = basic("beta-admin-" + stamp + ":beta-password-1");
    }

    @Nested
    @DisplayName("A workspace administrator")
    class WorkspaceAdministrator {

        @Test
        @DisplayName("sees only their own workspace's teams")
        void seesOnlyTheirOwnTeams() {
            JsonNode alphaTeams = get("/api/teams", alphaAuth, 200);
            JsonNode betaTeams = get("/api/teams", betaAuth, 200);

            assertThat(ids(alphaTeams)).contains(alphaTeamId).doesNotContain(betaTeamId);
            assertThat(ids(betaTeams)).contains(betaTeamId).doesNotContain(alphaTeamId);
        }

        @Test
        @DisplayName("cannot read another workspace's team by guessing its id")
        void cannotReadAnotherWorkspacesTeam() {
            // The list is filtered, so the only way in is a direct id. It answers 403.
            getExpecting("/api/teams/" + alphaTeamId + "/members", betaAuth, 403);
            getExpecting("/api/teams/" + betaTeamId + "/members", alphaAuth, 403);
        }

        @Test
        @DisplayName("cannot write into another workspace's team")
        void cannotWriteIntoAnotherWorkspace() {
            postExpecting("/api/teams/" + alphaTeamId + "/members",
                    "{\"name\":\"Intruder\",\"allocationPercent\":1.0}", betaAuth, 403);
            postExpecting("/api/teams/" + alphaTeamId + "/sprints",
                    """
                            {"name":"Intruder","startDate":"2026-07-01","endDate":"2026-07-10",
                             "workingDays":8,"hoursPerDay":8,"focusFactor":0.8}
                            """, betaAuth, 403);
        }

        @Test
        @DisplayName("cannot delete another workspace's team")
        void cannotDeleteAnotherWorkspacesTeam() {
            deleteExpecting("/api/teams/" + alphaTeamId, betaAuth, 403);
            assertThat(teamRepository.findById(alphaTeamId)).isPresent();
        }

        @Test
        @DisplayName("sees only their own workspace's accounts")
        void seesOnlyTheirOwnAccounts() {
            String alphaView = getBody("/api/users", alphaAuth, 200);
            String betaView = getBody("/api/users", betaAuth, 200);

            // Usernames disclose who works at the other company, which is information no
            // tenant is entitled to even without any data attached.
            assertThat(alphaView).doesNotContain("beta-admin-");
            assertThat(betaView).doesNotContain("alpha-admin-");
        }
    }

    @Nested
    @DisplayName("New records")
    class NewRecords {

        @Test
        @DisplayName("land in the creator's workspace, not one they could name")
        void landInTheCreatorsWorkspace() {
            long created = post("/api/teams", "{\"name\":\"Beta Second " + System.nanoTime() + "\"}",
                    betaAuth, 201).path("id").asLong();

            // Visible to Beta, invisible to Alpha. If the workspace came from the request
            // body instead of the caller, this is where it would go wrong.
            assertThat(ids(get("/api/teams", betaAuth, 200))).contains(created);
            assertThat(ids(get("/api/teams", alphaAuth, 200))).doesNotContain(created);
        }

        @Test
        @DisplayName("include accounts, which stay inside the workspace that made them")
        void accountsStayInTheirWorkspace() {
            String username = "beta-extra-" + System.nanoTime();
            post("/api/users",
                    "{\"username\":\"%s\",\"password\":\"a-long-password\",\"role\":\"VIEWER\"}"
                            .formatted(username), betaAuth, 201);

            assertThat(getBody("/api/users", betaAuth, 200)).contains(username);
            assertThat(getBody("/api/users", alphaAuth, 200)).doesNotContain(username);
        }
    }

    @Nested
    @DisplayName("The boundary itself")
    class TheBoundary {

        @Test
        @DisplayName("is not reachable through the API at all")
        void isNotReachableThroughTheApi() {
            // 404, not 403: there is no such endpoint. That is stronger than a guarded one
            // — an endpoint that exists can be mis-guarded, and creating or switching a
            // workspace over HTTP is the one operation that would make the boundary
            // negotiable. Workspaces are administered at the console.
            //
            // `ApiBoundaryTests.noEndpointExposesWorkspaces` is the guarantee that survives
            // a rename; this only checks the obvious path.
            postExpecting("/api/workspaces", "{\"name\":\"Mine\"}", betaAuth, 404);
        }

        @Test
        @DisplayName("still answers 404 for a team that does not exist, not 403")
        void absenceIsStillDistinctFromPermission() {
            // Tenancy must not collapse the distinction story 5.4 drew: a stale id and a
            // forbidden one are different problems and deserve different answers.
            getExpecting("/api/teams/99999999/members", alphaAuth, 404);
        }
    }

    private WorkspaceEntity workspace(String name, String slug) {
        WorkspaceEntity entity = new WorkspaceEntity();
        entity.setName(name);
        entity.setSlug(slug);
        return workspaceRepository.saveAndFlush(entity);
    }

    private TeamEntity team(WorkspaceEntity workspace, String name) {
        TeamEntity entity = new TeamEntity();
        entity.setName(name);
        entity.setWorkspace(workspace);
        return teamRepository.saveAndFlush(entity);
    }

    private void user(WorkspaceEntity workspace, String username, String password) {
        UserEntity entity = new UserEntity();
        entity.setWorkspace(workspace);
        entity.setUsername(username);
        entity.setPasswordHash(passwordEncoder.encode(password));
        entity.setRole(UserRole.PLANNER);
        entity.setEnabled(true);
        entity.setAllTeams(true);
        userRepository.saveAndFlush(entity);
    }

    private java.util.List<Long> ids(JsonNode array) {
        java.util.List<Long> ids = new java.util.ArrayList<>();
        array.forEach(node -> ids.add(node.path("id").asLong()));
        return ids;
    }

    private JsonNode get(String path, String auth, int expected) {
        return objectMapper.readTree(getBody(path, auth, expected));
    }

    private String getBody(String path, String auth, int expected) {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path))
                .header("Authorization", auth).GET().build());
        assertThat(response.statusCode()).as("GET %s -> %s", path, response.body()).isEqualTo(expected);
        return response.body();
    }

    private void getExpecting(String path, String auth, int expected) {
        getBody(path, auth, expected);
    }

    private JsonNode post(String path, String body, String auth, int expected) {
        return objectMapper.readTree(postExpecting(path, body, auth, expected));
    }

    private String postExpecting(String path, String body, String auth, int expected) {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path))
                .header("Authorization", auth)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build());
        assertThat(response.statusCode()).as("POST %s -> %s", path, response.body()).isEqualTo(expected);
        return response.body();
    }

    private void deleteExpecting(String path, String auth, int expected) {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path))
                .header("Authorization", auth).DELETE().build());
        assertThat(response.statusCode()).as("DELETE %s -> %s", path, response.body()).isEqualTo(expected);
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
