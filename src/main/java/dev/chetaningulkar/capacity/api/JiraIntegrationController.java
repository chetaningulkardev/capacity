package dev.chetaningulkar.capacity.api;

import dev.chetaningulkar.capacity.api.dto.JiraConnectionResponse;
import dev.chetaningulkar.capacity.api.dto.JiraImportRequest;
import dev.chetaningulkar.capacity.api.dto.JiraImportResult;
import dev.chetaningulkar.capacity.api.dto.JiraIssueResponse;
import dev.chetaningulkar.capacity.service.JiraImportService;
import dev.chetaningulkar.capacity.service.JiraIntegrationService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/integrations/jira")
public class JiraIntegrationController {

    private final JiraIntegrationService jiraIntegrationService;
    private final JiraImportService jiraImportService;

    public JiraIntegrationController(JiraIntegrationService jiraIntegrationService,
                                     JiraImportService jiraImportService) {
        this.jiraIntegrationService = jiraIntegrationService;
        this.jiraImportService = jiraImportService;
    }

    @GetMapping("/test")
    public JiraConnectionResponse testConnection() {
        return jiraIntegrationService.testConnection();
    }

    /** Lets the UI hide the push action on a deployment that has not opted in. */
    @GetMapping("/capabilities")
    public Map<String, Boolean> capabilities() {
        return Map.of("writeEnabled", jiraIntegrationService.isWriteEnabled());
    }

    @GetMapping("/project-issue")
    public JiraIssueResponse getProjectSampleIssue() {
        String projectKey = jiraIntegrationService.getConfiguredProjectKey();
        return jiraIntegrationService.getIssue(projectKey + "-1");
    }

    @GetMapping("/issue/{issueKey}")
    public JiraIssueResponse getIssue(@PathVariable String issueKey) {
        return jiraIntegrationService.getIssue(issueKey);
    }

    /**
     * Browses issues before importing them.
     *
     * With no {@code jql} the configured project's unfinished issues are returned, which
     * is what a planner wants nine times out of ten.
     */
    @GetMapping("/issues")
    public List<JiraIssueResponse> searchIssues(@RequestParam(required = false) String jql,
                                                @RequestParam(defaultValue = "50") int maxResults) {
        if (jql == null || jql.isBlank()) {
            return jiraIntegrationService.searchProjectBacklog(maxResults);
        }
        return jiraIntegrationService.search(jql, maxResults);
    }

    /** Creates a story in the sprint for each issue, skipping ones already imported. */
    @PostMapping("/sprints/{sprintId}/import")
    public JiraImportResult importIssues(@PathVariable Long sprintId,
                                         @Valid @RequestBody JiraImportRequest request) {
        return jiraImportService.importIssues(sprintId, request.issueKeys(),
                request.storyPoints(), request.complexity());
    }

    /** Pushes the sprint's estimates back onto the issues they were imported from. */
    @PostMapping("/sprints/{sprintId}/export")
    public JiraImportResult exportPoints(@PathVariable Long sprintId) {
        return jiraImportService.exportPoints(sprintId);
    }
}

