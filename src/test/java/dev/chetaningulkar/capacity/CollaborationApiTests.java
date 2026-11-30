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
 * Stories 7.4, 7.6, 7.7, 7.8 and 7.9 — the remaining Epic 7 features.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Collaboration and insight")
class CollaborationApiTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final String plannerAuth = basic("admin:admin123");
    private final String viewerAuth = basic("viewer:viewer123");

    @LocalServerPort
    private int port;

    private long teamId;
    private long otherTeamId;
    private long sprintId;
    private long soloMemberId;

    @BeforeEach
    void setUp() {
        long stamp = System.nanoTime();
        teamId = post("/api/teams", "{\"name\":\"Collab %s\"}".formatted(stamp), plannerAuth, 201)
                .path("id").asLong();
        otherTeamId = post("/api/teams", "{\"name\":\"Platform %s\"}".formatted(stamp), plannerAuth, 201)
                .path("id").asLong();

        // Two people share Java; only one knows Terraform. That asymmetry is the whole
        // point of the skill-coverage feature, so the fixture has to contain it.
        post("/api/teams/%d/members".formatted(teamId),
                "{\"name\":\"Asha\",\"allocationPercent\":1.0,\"role\":\"Developer\",\"skills\":\"Java, React\"}",
                plannerAuth, 201);
        post("/api/teams/%d/members".formatted(teamId),
                "{\"name\":\"Ben\",\"allocationPercent\":1.0,\"role\":\"Developer\",\"skills\":\"Java\"}",
                plannerAuth, 201);
        soloMemberId = post("/api/teams/%d/members".formatted(teamId),
                "{\"name\":\"Priya\",\"allocationPercent\":1.0,\"role\":\"SRE\",\"skills\":\"Terraform\"}",
                plannerAuth, 201).path("id").asLong();

        sprintId = post("/api/teams/%d/sprints".formatted(teamId), """
                {"name":"Sprint 1","startDate":"2026-05-04","endDate":"2026-05-15",
                 "workingDays":10,"hoursPerDay":8,"focusFactor":1.0}
                """, plannerAuth, 201).path("id").asLong();
    }

    @Nested
    @DisplayName("Skill coverage (7.4)")
    class SkillCoverage {

        @Test
        @DisplayName("flags a skill only one person has")
        void flagsSinglePointOfFailure() {
            JsonNode coverage = get("/api/sprints/%d/skill-coverage".formatted(sprintId), plannerAuth, 200);

            assertThat(skill(coverage, "Terraform").path("risk").asString()).isEqualTo("SINGLE_POINT");
            assertThat(skill(coverage, "Java").path("risk").asString()).isEqualTo("COVERED");
        }

        @Test
        @DisplayName("reports a skill as uncovered when its only holder is away")
        void reportsUncoveredWhenTheHolderIsAway() {
            // The whole sprint booked off. Leave is capped at 24 hours per entry — a day
            // cannot contain more — so this is ten separate days, which is also how a real
            // two-week absence is recorded.
            String[] workingDays = {"2026-05-04", "2026-05-05", "2026-05-06", "2026-05-07",
                    "2026-05-08", "2026-05-11", "2026-05-12", "2026-05-13", "2026-05-14", "2026-05-15"};
            for (String day : workingDays) {
                post("/api/sprints/%d/leaves".formatted(sprintId),
                        "{\"memberId\":%d,\"hours\":8,\"date\":\"%s\"}".formatted(soloMemberId, day),
                        plannerAuth, 200);
            }

            JsonNode coverage = get("/api/sprints/%d/skill-coverage".formatted(sprintId), plannerAuth, 200);

            assertThat(skill(coverage, "Terraform").path("risk").asString()).isEqualTo("UNCOVERED");
        }

        @Test
        @DisplayName("lists the worst risks first")
        void listsWorstFirst() {
            JsonNode coverage = get("/api/sprints/%d/skill-coverage".formatted(sprintId), plannerAuth, 200);

            // A planner reads top-down; the list should open with what to act on.
            assertThat(coverage.get(0).path("risk").asString()).isNotEqualTo("COVERED");
        }

        @Test
        @DisplayName("treats differently-cased spellings as one skill")
        void normalisesCase() {
            post("/api/teams/%d/members".formatted(teamId),
                    "{\"name\":\"Sam\",\"allocationPercent\":1.0,\"role\":\"Dev\",\"skills\":\"  java  \"}",
                    plannerAuth, 201);

            JsonNode coverage = get("/api/sprints/%d/skill-coverage".formatted(sprintId), plannerAuth, 200);

            // Otherwise "java" and "Java" are two skills, each looking like a smaller team
            // than it is.
            long javaEntries = 0;
            for (JsonNode entry : coverage) {
                if (entry.path("skill").asString().equalsIgnoreCase("java")) {
                    javaEntries++;
                }
            }
            assertThat(javaEntries).isEqualTo(1);
        }

        private JsonNode skill(JsonNode coverage, String name) {
            for (JsonNode entry : coverage) {
                if (entry.path("skill").asString().equalsIgnoreCase(name)) {
                    return entry;
                }
            }
            throw new AssertionError("No coverage entry for " + name + " in " + coverage);
        }
    }

    @Nested
    @DisplayName("Team health (7.8)")
    class TeamHealth {

        @Test
        @DisplayName("reports nothing rather than zero when there is no closed sprint")
        void reportsNothingWithoutHistory() {
            JsonNode health = get("/api/teams/%d/health".formatted(teamId), plannerAuth, 200);

            // Zero percent planning accuracy would read as a catastrophically bad team
            // rather than as a team that has not finished a sprint yet.
            assertThat(health.path("sprintsAnalysed").asInt()).isZero();
            assertThat(health.path("sprints")).isEmpty();
        }

        @Test
        @DisplayName("computes planning accuracy from delivered against committed")
        void computesPlanningAccuracy() {
            addStory(sprintId, "Done", 6, "DONE");
            addStory(sprintId, "Not done", 4, "TODO");
            closeSprint(sprintId);

            JsonNode health = get("/api/teams/%d/health".formatted(teamId), plannerAuth, 200);

            assertThat(health.path("sprintsAnalysed").asInt()).isEqualTo(1);
            assertThat(health.path("planningAccuracy").asDouble()).isEqualTo(60.0);
            // Spillover is the complement, and the number a team feels but rarely counts.
            assertThat(health.path("spilloverRate").asDouble()).isEqualTo(40.0);
        }

        @Test
        @DisplayName("does not count backfilled stories as churn")
        void doesNotCountBackfilledStoriesAsChurn() {
            // The sprint ran in the past; the stories are being typed in now. That is data
            // entry, not scope added mid-flight. Counting it reported 100% churn against
            // the seeded demo data — a confidently wrong number that discredits the whole
            // page, because a reader who knows it is nonsense stops believing the figures
            // that were right.
            long pastSprint = post("/api/teams/%d/sprints".formatted(teamId), """
                    {"name":"Long finished","startDate":"2024-01-08","endDate":"2024-01-19",
                     "workingDays":10,"hoursPerDay":8,"focusFactor":1.0}
                    """, plannerAuth, 201).path("id").asLong();
            addStory(pastSprint, "Backfilled", 5, "DONE");
            put("/api/sprints/%d".formatted(pastSprint), """
                    {"name":"Long finished","startDate":"2024-01-08","endDate":"2024-01-19","workingDays":10,
                     "hoursPerDay":8,"focusFactor":1.0,"status":"CLOSED"}
                    """, plannerAuth, 200);

            JsonNode health = get("/api/teams/%d/health".formatted(teamId), plannerAuth, 200);

            assertThat(health.path("churnRate").asDouble()).isZero();
        }

        @Test
        @DisplayName("ignores sprints that are still running")
        void ignoresOpenSprints() {
            addStory(sprintId, "In flight", 5, "TODO");

            JsonNode health = get("/api/teams/%d/health".formatted(teamId), plannerAuth, 200);

            // An open sprint has delivered part of its work by definition; counting it
            // would drag every average down for no reason.
            assertThat(health.path("sprintsAnalysed").asInt()).isZero();
        }
    }

    @Nested
    @DisplayName("Dependencies (7.6)")
    class Dependencies {

        @Test
        @DisplayName("records what one team is waiting on from another")
        void recordsADependency() {
            JsonNode raised = post("/api/teams/%d/dependencies".formatted(teamId), """
                    {"blockingTeamId":%d,"description":"Need the auth service endpoint","neededBy":"2026-05-10"}
                    """.formatted(otherTeamId), plannerAuth, 201);

            assertThat(raised.path("status").asString()).isEqualTo("OPEN");
            assertThat(raised.path("blockingTeamId").asLong()).isEqualTo(otherTeamId);
        }

        @Test
        @DisplayName("shows on both teams' boards")
        void showsOnBothBoards() {
            post("/api/teams/%d/dependencies".formatted(teamId), """
                    {"blockingTeamId":%d,"description":"Need the endpoint"}
                    """.formatted(otherTeamId), plannerAuth, 201);

            // The blocking team's half is the part that prompts action, so a board that
            // only showed what you are waiting on would be half a feature.
            assertThat(get("/api/teams/%d/dependencies".formatted(teamId), plannerAuth, 200)).hasSize(1);
            assertThat(get("/api/teams/%d/dependencies".formatted(otherTeamId), plannerAuth, 200)).hasSize(1);
        }

        @Test
        @DisplayName("refuses a team depending on itself")
        void refusesSelfDependency() {
            // That is a task, not a dependency, and allowing it makes every "who is
            // blocking us" report wrong.
            postExpecting("/api/teams/%d/dependencies".formatted(teamId), """
                    {"blockingTeamId":%d,"description":"Ourselves"}
                    """.formatted(teamId), plannerAuth, 400);
        }

        @Test
        @DisplayName("can be resolved from either side")
        void canBeResolved() {
            long id = post("/api/teams/%d/dependencies".formatted(teamId), """
                    {"blockingTeamId":%d,"description":"Need the endpoint"}
                    """.formatted(otherTeamId), plannerAuth, 201).path("id").asLong();

            JsonNode resolved = put("/api/dependencies/%d/status?status=RESOLVED".formatted(id),
                    plannerAuth, 200);

            assertThat(resolved.path("status").asString()).isEqualTo("RESOLVED");
        }

        @Test
        @DisplayName("is not something a viewer can raise")
        void viewerCannotRaise() {
            postExpecting("/api/teams/%d/dependencies".formatted(teamId), """
                    {"blockingTeamId":%d,"description":"Sneaky"}
                    """.formatted(otherTeamId), viewerAuth, 403);
        }
    }

    @Nested
    @DisplayName("Webhooks (7.9)")
    class Webhooks {

        @Test
        @DisplayName("never returns the URL, because the URL is the credential")
        void neverReturnsTheUrl() {
            String url = "https://hooks.example.com/services/TEAM/BUILD/FakeExampleToken";
            post("/api/teams/%d/webhooks".formatted(teamId), """
                    {"label":"Team channel","url":"%s","event":"OVER_COMMITMENT"}
                    """.formatted(url), plannerAuth, 201);

            String listed = getBody("/api/teams/%d/webhooks".formatted(teamId), plannerAuth, 200);

            // Anyone holding this URL can post into the channel. Returning it would put it
            // in every browser cache and every screenshot of the settings page.
            assertThat(listed).doesNotContain("FakeExampleToken");
            assertThat(listed).doesNotContain("/services/TEAM");
            assertThat(listed).contains("hooks.example.com");
        }

        @Test
        @DisplayName("refuses a URL pointing inside the network")
        void refusesInternalUrl() {
            postExpecting("/api/teams/%d/webhooks".formatted(teamId), """
                    {"label":"Metadata","url":"https://169.254.169.254/latest/meta-data/","event":"SPRINT_CLOSED"}
                    """, plannerAuth, 400);
        }

        @Test
        @DisplayName("backup and restore are disabled without changing stored data")
        void backupRestoreIsDisabled() {
            post("/api/teams/%d/webhooks".formatted(teamId), """
                    {"label":"Team channel","url":"https://hooks.example.com/services/demo/example/token","event":"SPRINT_CLOSED"}
                    """, plannerAuth, 201);
            post("/api/teams/%d/dependencies".formatted(teamId), """
                    {"blockingTeamId":%d,"description":"Need the endpoint"}
                    """.formatted(otherTeamId), plannerAuth, 201);

            getBody("/api/backup", plannerAuth, 403);
            postExpecting("/api/backup/restore", "{}", plannerAuth, 403);
            assertThat(get("/api/teams/%d/webhooks".formatted(teamId), plannerAuth, 200)).hasSize(1);
            assertThat(get("/api/teams/%d/dependencies".formatted(teamId), plannerAuth, 200)).hasSize(1);
        }

        @Test
        @DisplayName("can be disabled without being deleted")
        void canBeDisabled() {
            long id = post("/api/teams/%d/webhooks".formatted(teamId), """
                    {"label":"Team channel","url":"https://hooks.example.com/services/demo/example/token","event":"SPRINT_CLOSED"}
                    """, plannerAuth, 201).path("id").asLong();

            // Muting a noisy channel should not mean losing the configuration and having
            // to find the URL again.
            assertThat(put("/api/webhooks/%d/enabled?enabled=false".formatted(id), plannerAuth, 200)
                    .path("enabled").asBoolean()).isFalse();
        }
    }

    @Nested
    @DisplayName("PDF report (7.7)")
    class PdfReport {

        @Test
        @DisplayName("is a real PDF, not an error page with the wrong content type")
        void isARealPdf() {
            HttpResponse<byte[]> response = sendBytes(HttpRequest
                    .newBuilder(uri("/api/reports/sprints/%d/report.pdf".formatted(sprintId)))
                    .header("Authorization", plannerAuth)
                    .GET().build());

            assertThat(response.statusCode()).isEqualTo(200);
            assertThat(response.headers().firstValue("Content-Type").orElse(""))
                    .contains("application/pdf");
            // The magic number. A 200 with an HTML error body would otherwise pass.
            assertThat(new String(response.body(), 0, 4, StandardCharsets.ISO_8859_1)).isEqualTo("%PDF");
            assertThat(response.body().length).isGreaterThan(1000);
        }

        @Test
        @DisplayName("is offered as a download with the sprint in the filename")
        void isADownload() {
            HttpResponse<byte[]> response = sendBytes(HttpRequest
                    .newBuilder(uri("/api/reports/sprints/%d/report.pdf".formatted(sprintId)))
                    .header("Authorization", plannerAuth)
                    .GET().build());

            assertThat(response.headers().firstValue("Content-Disposition").orElse(""))
                    .contains("attachment")
                    .contains("sprint-" + sprintId);
        }

        @Test
        @DisplayName("is readable by a viewer, who is usually the one asked for it")
        void viewerMayDownload() {
            HttpResponse<byte[]> response = sendBytes(HttpRequest
                    .newBuilder(uri("/api/reports/sprints/%d/report.pdf".formatted(sprintId)))
                    .header("Authorization", viewerAuth)
                    .GET().build());

            assertThat(response.statusCode()).isEqualTo(200);
        }
    }

    private void addStory(long sprint, String title, double points, String status) {
        post("/api/sprints/%d/stories".formatted(sprint), """
                {"title":"%s","type":"STORY","memberId":null,"storyPoints":%s,
                 "complexity":3,"status":"%s","acceptance":""}
                """.formatted(title, points, status), plannerAuth, 201);
    }

    private void closeSprint(long sprint) {
        put("/api/sprints/%d".formatted(sprint), """
                {"name":"Sprint 1","startDate":"2026-05-04","endDate":"2026-05-15","workingDays":10,
                 "hoursPerDay":8,"focusFactor":1.0,"status":"CLOSED"}
                """, plannerAuth, 200);
    }

    private JsonNode get(String path, String auth, int expectedStatus) {
        return objectMapper.readTree(getBody(path, auth, expectedStatus));
    }

    private String getBody(String path, String auth, int expectedStatus) {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path))
                .header("Authorization", auth).GET().build());
        assertThat(response.statusCode()).as("GET %s -> %s", path, response.body()).isEqualTo(expectedStatus);
        return response.body();
    }

    private JsonNode post(String path, String body, String auth, int expectedStatus) {
        return objectMapper.readTree(postExpecting(path, body, auth, expectedStatus));
    }

    private String postExpecting(String path, String body, String auth, int expectedStatus) {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path))
                .header("Authorization", auth)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build());
        assertThat(response.statusCode()).as("POST %s -> %s", path, response.body()).isEqualTo(expectedStatus);
        return response.body();
    }

    private JsonNode put(String path, String auth, int expectedStatus) {
        return put(path, "", auth, expectedStatus);
    }

    private JsonNode put(String path, String body, String auth, int expectedStatus) {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path))
                .header("Authorization", auth)
                .header("Content-Type", "application/json")
                .PUT(HttpRequest.BodyPublishers.ofString(body))
                .build());
        assertThat(response.statusCode()).as("PUT %s -> %s", path, response.body()).isEqualTo(expectedStatus);
        return response.body().isBlank() ? objectMapper.createObjectNode()
                : objectMapper.readTree(response.body());
    }

    private HttpResponse<String> send(HttpRequest request) {
        try {
            return httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private HttpResponse<byte[]> sendBytes(HttpRequest request) {
        try {
            return httpClient.send(request, HttpResponse.BodyHandlers.ofByteArray());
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
