package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.api.dto.JiraImportResult;
import dev.chetaningulkar.capacity.api.dto.JiraIssueResponse;
import dev.chetaningulkar.capacity.api.dto.StoryRequest;
import dev.chetaningulkar.capacity.model.Story;
import dev.chetaningulkar.capacity.model.StoryStatus;
import dev.chetaningulkar.capacity.model.StoryType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Importing a backlog is the point of the connector: it removes the double data entry a
 * planner otherwise does by hand. The behaviours that matter are the ones that make a
 * repeat import safe.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("JiraImportService")
class JiraImportServiceTest {

    private static final long SPRINT_ID = 7L;

    @Mock
    private JiraIntegrationService jiraService;

    @Mock
    private StoryService storyService;

    @Mock
    private AuditService auditService;

    @InjectMocks
    private JiraImportService service;

    @Nested
    @DisplayName("importing")
    class Importing {

        @Test
        @DisplayName("creates one story per issue, titled so it can be traced back to Jira")
        void createsStories() {
            given(issue("DEMO-12", "Login page", "To Do"));

            service.importIssues(SPRINT_ID, List.of("DEMO-12"), 5.0, 4);

            StoryRequest request = capturedRequest();
            assertThat(request.title()).isEqualTo("DEMO-12 — Login page");
            assertThat(request.storyPoints()).isEqualTo(5.0);
            assertThat(request.complexity()).isEqualTo(4);
            assertThat(request.type()).isEqualTo(StoryType.STORY);
            assertThat(request.acceptance()).contains("DEMO-12");
        }

        @Test
        @DisplayName("normalises a lower-case key so DEMO-12 and demo-12 are the same issue")
        void normalisesKeys() {
            given(issue("DEMO-12", "Login page", "To Do"));

            service.importIssues(SPRINT_ID, List.of("  demo-12 "), null, null);

            verify(jiraService).getIssue("DEMO-12");
        }

        @Test
        @DisplayName("skips an issue already imported into the sprint rather than duplicating it")
        void skipsDuplicates() {
            when(storyService.listStories(SPRINT_ID))
                    .thenReturn(List.of(story("DEMO-12 — Login page")));

            JiraImportResult result = service.importIssues(SPRINT_ID, List.of("DEMO-12"), null, null);

            assertThat(result.skipped()).containsExactly("DEMO-12");
            assertThat(result.imported()).isEmpty();
            verify(storyService, never()).addStory(anyLong(), any());
        }

        @Test
        @DisplayName("reports an unreachable issue instead of discarding the ones that worked")
        void isolatesFailures() {
            when(storyService.listStories(SPRINT_ID)).thenReturn(List.of());
            when(jiraService.getIssue("DEMO-12")).thenReturn(issueResponse("DEMO-12", "Login page", "To Do"));
            when(jiraService.getIssue("DEMO-99"))
                    .thenThrow(new ResponseStatusException(HttpStatus.BAD_REQUEST, "Issue not found in Jira: DEMO-99"));
            when(storyService.addStory(eq(SPRINT_ID), any())).thenReturn(story("DEMO-12 — Login page"));

            JiraImportResult result = service.importIssues(SPRINT_ID, List.of("DEMO-12", "DEMO-99"), null, null);

            assertThat(result.imported()).hasSize(1);
            assertThat(result.failed()).hasSize(1);
            assertThat(result.failed().get(0)).contains("DEMO-99");
        }

        @Test
        @DisplayName("rejects an empty request rather than reporting a successful no-op")
        void rejectsEmptyRequest() {
            assertThatThrownBy(() -> service.importIssues(SPRINT_ID, List.of(), null, null))
                    .isInstanceOf(ResponseStatusException.class)
                    .hasMessageContaining("At least one issue key is required");
        }

        @Test
        @DisplayName("records the import in the audit trail")
        void isAudited() {
            given(issue("DEMO-12", "Login page", "To Do"));

            service.importIssues(SPRINT_ID, List.of("DEMO-12"), null, null);

            verify(auditService).record(eq("JIRA_IMPORTED"), eq("Sprint"), eq(SPRINT_ID), any());
        }
    }

    @Nested
    @DisplayName("status mapping")
    class StatusMapping {

        @Test
        @DisplayName("treats Jira's finished states as DONE")
        void mapsDone() {
            assertThat(statusFor("Done")).isEqualTo(StoryStatus.DONE);
            assertThat(statusFor("Closed")).isEqualTo(StoryStatus.DONE);
            assertThat(statusFor("Resolved")).isEqualTo(StoryStatus.DONE);
        }

        @Test
        @DisplayName("treats work underway as IN_PROGRESS")
        void mapsInProgress() {
            assertThat(statusFor("In Progress")).isEqualTo(StoryStatus.IN_PROGRESS);
            assertThat(statusFor("In Review")).isEqualTo(StoryStatus.IN_PROGRESS);
            assertThat(statusFor("Testing")).isEqualTo(StoryStatus.IN_PROGRESS);
        }

        @Test
        @DisplayName("falls back to TODO for a workflow it does not recognise")
        void mapsUnknownToTodo() {
            // Jira workflows are per-project and unbounded, so reporting an unknown state
            // as done on a guess would overstate what the team has delivered.
            assertThat(statusFor("Awaiting Triage")).isEqualTo(StoryStatus.TODO);
            assertThat(statusFor(null)).isEqualTo(StoryStatus.TODO);
        }

        private StoryStatus statusFor(String jiraStatus) {
            given(issue("DEMO-1", "Anything", jiraStatus));
            service.importIssues(SPRINT_ID, List.of("DEMO-1"), null, null);
            return capturedRequest().status();
        }
    }

    // ---------- helpers ----------

    private void given(JiraIssueResponse issue) {
        when(storyService.listStories(SPRINT_ID)).thenReturn(List.of());
        when(jiraService.getIssue(issue.key())).thenReturn(issue);
        when(storyService.addStory(eq(SPRINT_ID), any())).thenReturn(story(issue.key() + " — " + issue.summary()));
    }

    /** The most recent request, so a test may drive several imports in a row. */
    private StoryRequest capturedRequest() {
        ArgumentCaptor<StoryRequest> captor = ArgumentCaptor.forClass(StoryRequest.class);
        verify(storyService, atLeastOnce()).addStory(eq(SPRINT_ID), captor.capture());
        return captor.getValue();
    }

    private static JiraIssueResponse issue(String key, String summary, String status) {
        return issueResponse(key, summary, status);
    }

    private static JiraIssueResponse issueResponse(String key, String summary, String status) {
        return new JiraIssueResponse(key, summary, status, null);
    }

    private static Story story(String title) {
        return new Story(1L, SPRINT_ID, null, title, StoryType.STORY, 1.0, 3, StoryStatus.TODO, "");
    }
}
