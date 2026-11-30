package dev.chetaningulkar.capacity.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "jira")
public class JiraProperties {

    private String baseUrl;
    private String username;
    private String apiToken;
    private String projectKey;
    private String authMode;

    /**
     * The custom field holding story points, e.g. {@code customfield_10016}.
     *
     * Jira exposes story points under an id that differs per instance, so there is no
     * safe default: a hardcoded guess either silently writes nothing or, worse, writes a
     * number into whatever unrelated field happens to share that id. Leaving it unset
     * disables writing points back rather than guessing.
     */
    private String storyPointsField;

    /** Whether pushing changes back to Jira is permitted at all. Off by default. */
    private boolean writeEnabled = false;

    public String getStoryPointsField() {
        return storyPointsField;
    }

    public void setStoryPointsField(String storyPointsField) {
        this.storyPointsField = storyPointsField;
    }

    public boolean isWriteEnabled() {
        return writeEnabled;
    }

    public void setWriteEnabled(boolean writeEnabled) {
        this.writeEnabled = writeEnabled;
    }

    public String getBaseUrl() {
        return baseUrl;
    }

    public void setBaseUrl(String baseUrl) {
        this.baseUrl = baseUrl;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getApiToken() {
        return apiToken;
    }

    public void setApiToken(String apiToken) {
        this.apiToken = apiToken;
    }

    public String getProjectKey() {
        return projectKey;
    }

    public void setProjectKey(String projectKey) {
        this.projectKey = projectKey;
    }

    public String getAuthMode() {
        return authMode;
    }

    public void setAuthMode(String authMode) {
        this.authMode = authMode;
    }
}

