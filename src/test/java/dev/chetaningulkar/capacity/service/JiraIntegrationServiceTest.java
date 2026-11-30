package dev.chetaningulkar.capacity.service;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import dev.chetaningulkar.capacity.api.dto.JiraConnectionResponse;
import dev.chetaningulkar.capacity.api.dto.JiraIssueResponse;
import dev.chetaningulkar.capacity.config.JiraProperties;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Exercises the Jira client against a stub Jira rather than a real one.
 *
 * Everything worth testing here is how the client behaves when Jira answers badly — the
 * wrong status, a missing issue, a rejected field — and those paths are exactly the ones
 * a live integration cannot be made to produce on demand.
 */
@DisplayName("JiraIntegrationService")
class JiraIntegrationServiceTest {

    private HttpServer server;
    private JiraProperties properties;
    private JiraIntegrationService service;

    /** Requests the stub received, so a test can assert what was actually sent. */
    private final List<RecordedRequest> received = new ArrayList<>();

    private final Map<String, Response> responses = new LinkedHashMap<>();

    @BeforeEach
    void startStubJira() throws IOException {
        server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        server.createContext("/", exchange -> {
            String body = readBody(exchange);
            received.add(new RecordedRequest(exchange.getRequestMethod(),
                    exchange.getRequestURI().toString(), body));

            Response response = responses.entrySet().stream()
                    .filter(entry -> exchange.getRequestURI().getPath().startsWith(entry.getKey()))
                    .map(Map.Entry::getValue)
                    .findFirst()
                    .orElse(new Response(404, "{}"));
            respond(exchange, response);
        });
        server.start();

        properties = new JiraProperties();
        properties.setBaseUrl("http://localhost:" + server.getAddress().getPort());
        properties.setUsername("planner");
        properties.setApiToken("token");
        properties.setAuthMode("basic");
        properties.setProjectKey("DEMO");
        service = new JiraIntegrationService(properties);
    }

    @AfterEach
    void stopStubJira() {
        server.stop(0);
    }

    @Nested
    @DisplayName("connection check")
    class ConnectionCheck {

        @Test
        @DisplayName("reports the account Jira recognised")
        void reportsAccount() {
            stub("/rest/api/2/myself", 200, """
                    {"displayName":"Asha Patel","name":"asha","emailAddress":"asha@example.com"}
                    """);

            JiraConnectionResponse result = service.testConnection();

            assertThat(result.success()).isTrue();
            assertThat(result.displayName()).isEqualTo("Asha Patel");
            assertThat(result.account()).isEqualTo("asha");
        }

        @Test
        @DisplayName("answers a rejected token as a failed check, not an exception")
        void reportsRejectedCredentials() {
            // A bad token is a normal answer for a settings page, so it must not surface
            // as a stack trace the user cannot act on.
            stub("/rest/api/2/myself", 401, "{}");

            JiraConnectionResponse result = service.testConnection();

            assertThat(result.success()).isFalse();
            assertThat(result.status()).isEqualTo(401);
        }

        @Test
        @DisplayName("answers a missing token without ever calling Jira")
        void reportsMissingConfiguration() {
            properties.setApiToken("");

            JiraConnectionResponse result = service.testConnection();

            assertThat(result.success()).isFalse();
            assertThat(result.message()).contains("API token is not configured");
            assertThat(received).isEmpty();
        }
    }

    @Nested
    @DisplayName("reading issues")
    class ReadingIssues {

        @Test
        @DisplayName("maps an issue onto this application's own shape")
        void mapsIssue() {
            stub("/rest/api/2/issue/", 200, """
                    {"key":"DEMO-12","fields":{"summary":"Login page","status":{"name":"In Progress"},
                     "assignee":{"displayName":"Asha Patel"}}}
                    """);

            JiraIssueResponse issue = service.getIssue("DEMO-12");

            assertThat(issue.key()).isEqualTo("DEMO-12");
            assertThat(issue.summary()).isEqualTo("Login page");
            assertThat(issue.status()).isEqualTo("In Progress");
            assertThat(issue.assignee()).isEqualTo("Asha Patel");
        }

        @Test
        @DisplayName("leaves an unassigned issue's assignee null rather than inventing one")
        void handlesUnassignedIssue() {
            stub("/rest/api/2/issue/", 200, """
                    {"key":"DEMO-13","fields":{"summary":"Search","status":{"name":"To Do"},"assignee":null}}
                    """);

            assertThat(service.getIssue("DEMO-13").assignee()).isNull();
        }

        @Test
        @DisplayName("turns a missing issue into a 400 the user can act on")
        void reportsMissingIssue() {
            stub("/rest/api/2/issue/", 404, "{}");

            assertThatThrownBy(() -> service.getIssue("DEMO-99"))
                    .isInstanceOf(ResponseStatusException.class)
                    .hasMessageContaining("Issue not found in Jira: DEMO-99");
        }

        @Test
        @DisplayName("reports a Jira outage as a bad gateway rather than a bad request")
        void reportsUpstreamFailure() {
            // The caller did nothing wrong, so blaming their request would be misleading.
            stub("/rest/api/2/issue/", 503, "{}");

            assertThatThrownBy(() -> service.getIssue("DEMO-12"))
                    .isInstanceOf(ResponseStatusException.class)
                    .hasMessageContaining("502");
        }
    }

    @Nested
    @DisplayName("searching")
    class Searching {

        @Test
        @DisplayName("returns every issue the query matched")
        void returnsResults() {
            stub("/rest/api/2/search", 200, """
                    {"issues":[
                      {"key":"DEMO-1","fields":{"summary":"One","status":{"name":"To Do"},"assignee":null}},
                      {"key":"DEMO-2","fields":{"summary":"Two","status":{"name":"Done"},"assignee":null}}
                    ]}
                    """);

            List<JiraIssueResponse> issues = service.search("project = DEMO", 50);

            assertThat(issues).hasSize(2);
            assertThat(issues.get(1).key()).isEqualTo("DEMO-2");
        }

        @Test
        @DisplayName("caps the page size so one import cannot pull a whole backlog")
        void capsMaxResults() {
            stub("/rest/api/2/search", 200, """
                    {"issues":[]}
                    """);

            service.search("project = DEMO", 100_000);

            assertThat(received.get(0).uri()).contains("maxResults=100");
        }

        @Test
        @DisplayName("defaults the project backlog query to unfinished issues")
        void backlogExcludesDoneWork() {
            stub("/rest/api/2/search", 200, """
                    {"issues":[]}
                    """);

            service.searchProjectBacklog(10);

            assertThat(received.get(0).uri()).contains("statusCategory+%21%3D+Done");
        }

        @Test
        @DisplayName("blames the query, not Jira, when the JQL is rejected")
        void reportsBadJql() {
            stub("/rest/api/2/search", 400, "{}");

            assertThatThrownBy(() -> service.search("not valid jql", 10))
                    .isInstanceOf(ResponseStatusException.class)
                    .hasMessageContaining("Check the JQL syntax");
        }
    }

    @Nested
    @DisplayName("writing back")
    class WritingBack {

        @Test
        @DisplayName("is refused unless the deployment opted in")
        void refusedWhenDisabled() {
            properties.setStoryPointsField("customfield_10016");

            assertThatThrownBy(() -> service.updateIssuePoints("DEMO-12", 5))
                    .hasMessageContaining("Writing to Jira is disabled");
            assertThat(received).isEmpty();
        }

        @Test
        @DisplayName("is refused when nobody named the story points field")
        void refusedWithoutFieldId() {
            // The id differs per Jira instance, so a guess would write a number into
            // whatever unrelated field happens to share it.
            properties.setWriteEnabled(true);

            assertThatThrownBy(() -> service.updateIssuePoints("DEMO-12", 5))
                    .hasMessageContaining("JIRA_STORY_POINTS_FIELD is not set");
            assertThat(received).isEmpty();
        }

        @Test
        @DisplayName("puts the points into the configured field")
        void writesPoints() {
            properties.setWriteEnabled(true);
            properties.setStoryPointsField("customfield_10016");
            stub("/rest/api/2/issue/", 204, "");

            service.updateIssuePoints("DEMO-12", 5);

            RecordedRequest request = received.get(0);
            assertThat(request.method()).isEqualTo("PUT");
            assertThat(request.body()).contains("\"customfield_10016\":5.0");
        }

        @Test
        @DisplayName("explains a rejected field instead of reporting a generic failure")
        void explainsRejectedField() {
            properties.setWriteEnabled(true);
            properties.setStoryPointsField("customfield_99999");
            stub("/rest/api/2/issue/", 400, "{}");

            assertThatThrownBy(() -> service.updateIssuePoints("DEMO-12", 5))
                    .hasMessageContaining("customfield_99999")
                    .hasMessageContaining("story points field");
        }

        @Test
        @DisplayName("reports itself as unavailable until both settings are present")
        void capabilityReflectsConfiguration() {
            assertThat(service.isWriteEnabled()).isFalse();

            properties.setWriteEnabled(true);
            assertThat(service.isWriteEnabled()).isFalse();

            properties.setStoryPointsField("customfield_10016");
            assertThat(service.isWriteEnabled()).isTrue();
        }
    }

    // ---------- stub plumbing ----------

    private void stub(String pathPrefix, int status, String body) {
        responses.put(pathPrefix, new Response(status, body));
    }

    private static void respond(HttpExchange exchange, Response response) throws IOException {
        byte[] bytes = response.body().getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json");
        // A 204 must not declare a body length, or the client waits for one that never comes.
        exchange.sendResponseHeaders(response.status(), bytes.length == 0 ? -1 : bytes.length);
        if (bytes.length > 0) {
            exchange.getResponseBody().write(bytes);
        }
        exchange.close();
    }

    private static String readBody(HttpExchange exchange) throws IOException {
        try (InputStream input = exchange.getRequestBody()) {
            return new String(input.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private record Response(int status, String body) {
    }

    private record RecordedRequest(String method, String uri, String body) {
    }
}
