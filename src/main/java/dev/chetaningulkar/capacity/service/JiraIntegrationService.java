package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.api.dto.JiraConnectionResponse;
import dev.chetaningulkar.capacity.api.dto.JiraIssueResponse;
import dev.chetaningulkar.capacity.config.JiraProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.BAD_GATEWAY;
import static org.springframework.http.HttpStatus.INTERNAL_SERVER_ERROR;

@Service
public class JiraIntegrationService {

    /** A whole backlog is never a sensible single import. */
    private static final int MAX_SEARCH_RESULTS = 100;

    private final JiraProperties jiraProperties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public JiraIntegrationService(JiraProperties jiraProperties) {
        this.jiraProperties = jiraProperties;
        this.objectMapper = new ObjectMapper();
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    public JiraConnectionResponse testConnection() {
        try {
            validateConfig();
            HttpResponse<String> response = sendGet("/rest/api/2/myself");
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                JsonNode body = parse(response.body());
                String displayName = text(body, "displayName");
                String account = text(body, "name");
                if (account == null || account.isBlank()) {
                    account = text(body, "emailAddress");
                }
                return new JiraConnectionResponse(true, response.statusCode(), "Connected to Jira", displayName, account);
            }
            return new JiraConnectionResponse(false, response.statusCode(), "Jira authentication failed", null, null);
        } catch (ResponseStatusException ex) {
            String message = ex.getReason() == null || ex.getReason().isBlank()
                    ? "Jira connection check failed"
                    : ex.getReason();
            return new JiraConnectionResponse(false, ex.getStatusCode().value(), message, null, null);
        }
    }

    public JiraIssueResponse getIssue(String issueKey) {
        validateConfig();
        if (issueKey == null || issueKey.isBlank()) {
            throw new ResponseStatusException(BAD_REQUEST, "Issue key is required");
        }

        String encoded = URLEncoder.encode(issueKey, StandardCharsets.UTF_8);
        HttpResponse<String> response = sendGet("/rest/api/2/issue/" + encoded + "?fields=summary,status,assignee");
        if (response.statusCode() == 404) {
            throw new ResponseStatusException(BAD_REQUEST, "Issue not found in Jira: " + issueKey);
        }
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new ResponseStatusException(BAD_GATEWAY, "Jira issue call failed with status " + response.statusCode());
        }

        return toIssue(parse(response.body()));
    }

    private JiraIssueResponse toIssue(JsonNode root) {
        JsonNode fields = root.path("fields");
        return new JiraIssueResponse(
                text(root, "key"),
                text(fields, "summary"),
                text(fields.path("status"), "name"),
                text(fields.path("assignee"), "displayName")
        );
    }

    /**
     * Searches Jira with JQL and returns the issues as this application's own shape.
     *
     * Story points are read from the first custom field that carries them: Jira exposes
     * them under an instance-specific id (commonly {@code customfield_10016}), so a
     * hardcoded field name works on one Jira and silently returns zero on the next.
     */
    public List<JiraIssueResponse> search(String jql, int maxResults) {
        validateConfig();
        if (jql == null || jql.isBlank()) {
            throw new ResponseStatusException(BAD_REQUEST, "A JQL query is required");
        }
        // Capped so one import cannot pull an entire backlog into a sprint by accident.
        int limit = Math.min(Math.max(maxResults, 1), MAX_SEARCH_RESULTS);
        String encoded = URLEncoder.encode(jql, StandardCharsets.UTF_8);
        HttpResponse<String> response = sendGet(
                "/rest/api/2/search?jql=" + encoded + "&maxResults=" + limit + "&fields=summary,status,assignee,issuetype");
        if (response.statusCode() == 400) {
            throw new ResponseStatusException(BAD_REQUEST, "Jira rejected the query. Check the JQL syntax.");
        }
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new ResponseStatusException(BAD_GATEWAY, "Jira search failed with status " + response.statusCode());
        }

        List<JiraIssueResponse> issues = new ArrayList<>();
        for (JsonNode issue : parse(response.body()).path("issues")) {
            issues.add(toIssue(issue));
        }
        return issues;
    }

    /** Every issue of the configured project that is not already finished. */
    public List<JiraIssueResponse> searchProjectBacklog(int maxResults) {
        return search("project = \"" + getConfiguredProjectKey() + "\" AND statusCategory != Done ORDER BY rank",
                maxResults);
    }

    /**
     * Writes a story's estimate back onto its Jira issue.
     *
     * Refused unless the deployment has explicitly opted in <em>and</em> named the custom
     * field holding story points. Both gates exist because the field id differs per Jira
     * instance: guessing it would either write nothing or write a number into whatever
     * unrelated field shares that id, corrupting the team's tracker rather than this
     * application's data.
     */
    public void updateIssuePoints(String issueKey, double storyPoints) {
        validateConfig();
        requireWriteEnabled();
        if (issueKey == null || issueKey.isBlank()) {
            throw new ResponseStatusException(BAD_REQUEST, "Issue key is required");
        }

        String field = jiraProperties.getStoryPointsField();
        String body = "{\"fields\":{\"" + field + "\":" + storyPoints + "}}";
        HttpResponse<String> response = sendPut(
                "/rest/api/2/issue/" + URLEncoder.encode(issueKey, StandardCharsets.UTF_8), body);

        if (response.statusCode() == 404) {
            throw new ResponseStatusException(BAD_REQUEST, "Issue not found in Jira: " + issueKey);
        }
        if (response.statusCode() == 400) {
            // Almost always a wrong field id or a field the account cannot edit, and the
            // fix is configuration rather than a retry.
            throw new ResponseStatusException(BAD_REQUEST,
                    "Jira rejected the update. Check that '" + field
                            + "' is the story points field and that the account may edit it.");
        }
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new ResponseStatusException(BAD_GATEWAY,
                    "Jira update failed with status " + response.statusCode());
        }
    }

    /** True when this deployment is configured to write back, so the UI can hide the action. */
    public boolean isWriteEnabled() {
        return jiraProperties.isWriteEnabled()
                && jiraProperties.getStoryPointsField() != null
                && !jiraProperties.getStoryPointsField().isBlank();
    }

    private void requireWriteEnabled() {
        if (!jiraProperties.isWriteEnabled()) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "Writing to Jira is disabled. Set JIRA_WRITE_ENABLED=true to allow it.");
        }
        if (jiraProperties.getStoryPointsField() == null || jiraProperties.getStoryPointsField().isBlank()) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "JIRA_STORY_POINTS_FIELD is not set, so the server does not know which field holds "
                            + "story points. Jira exposes it under an instance-specific id.");
        }
    }

    private HttpResponse<String> sendPut(String path, String body) {
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(normalizeBaseUrl() + path))
                    .header("Accept", "application/json")
                    .header("Content-Type", "application/json")
                    .header("Authorization", buildBasicAuth())
                    .timeout(Duration.ofSeconds(20))
                    .PUT(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            return httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(BAD_GATEWAY, "Unable to reach Jira", ex);
        } catch (IOException ex) {
            throw new ResponseStatusException(BAD_GATEWAY, "Unable to reach Jira", ex);
        }
    }

    public String getConfiguredProjectKey() {
        String projectKey = jiraProperties.getProjectKey();
        if (projectKey == null || projectKey.isBlank()) {
            throw new ResponseStatusException(BAD_REQUEST, "Jira project key is not configured");
        }
        return projectKey;
    }

    private HttpResponse<String> sendGet(String path) {
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(normalizeBaseUrl() + path))
                    .header("Accept", "application/json")
                    .header("Authorization", buildBasicAuth())
                    .timeout(Duration.ofSeconds(20))
                    .GET()
                    .build();
            return httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(BAD_GATEWAY, "Unable to reach Jira", ex);
        } catch (IOException ex) {
            throw new ResponseStatusException(BAD_GATEWAY, "Unable to reach Jira", ex);
        }
    }

    private String normalizeBaseUrl() {
        String baseUrl = jiraProperties.getBaseUrl();
        if (baseUrl == null || baseUrl.isBlank()) {
            throw new ResponseStatusException(BAD_REQUEST, "Jira base URL is not configured");
        }
        if (baseUrl.endsWith("/")) {
            return baseUrl.substring(0, baseUrl.length() - 1);
        }
        return baseUrl;
    }

    private void validateConfig() {
        if (jiraProperties.getApiToken() == null || jiraProperties.getApiToken().isBlank()) {
            throw new ResponseStatusException(BAD_REQUEST, "Jira API token is not configured");
        }
        String mode = resolveAuthMode();
        if ("basic".equals(mode) && (jiraProperties.getUsername() == null || jiraProperties.getUsername().isBlank())) {
            throw new ResponseStatusException(BAD_REQUEST, "Jira username is not configured for basic auth");
        }
    }

    private String buildBasicAuth() {
        String mode = resolveAuthMode();
        if ("bearer".equals(mode)) {
            return "Bearer " + jiraProperties.getApiToken();
        }
        String raw = jiraProperties.getUsername() + ":" + jiraProperties.getApiToken();
        return "Basic " + Base64.getEncoder().encodeToString(raw.getBytes(StandardCharsets.UTF_8));
    }

    private String resolveAuthMode() {
        String configured = jiraProperties.getAuthMode();
        if (configured == null || configured.isBlank() || "auto".equalsIgnoreCase(configured)) {
            String username = jiraProperties.getUsername();
            return (username == null || username.isBlank()) ? "bearer" : "basic";
        }
        String normalized = configured.toLowerCase(Locale.ROOT);
        if (!"basic".equals(normalized) && !"bearer".equals(normalized)) {
            throw new ResponseStatusException(BAD_REQUEST, "jira.auth-mode must be one of: auto, basic, bearer");
        }
        return normalized;
    }

    private JsonNode parse(String body) {
        try {
            return objectMapper.readTree(body);
        } catch (IOException ex) {
            throw new ResponseStatusException(INTERNAL_SERVER_ERROR, "Invalid Jira response", ex);
        }
    }

    private String text(JsonNode node, String field) {
        JsonNode value = node.path(field);
        return value.isMissingNode() || value.isNull() ? null : value.asText();
    }
}

