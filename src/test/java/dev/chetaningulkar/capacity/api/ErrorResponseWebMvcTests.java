package dev.chetaningulkar.capacity.api;

import dev.chetaningulkar.capacity.service.AuditService;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * Story 6.2 — the error responses, exercised through the web layer alone.
 *
 * Every other test in this repository drives a real server against a real database, which
 * is the right way to prove the application works but a poor way to reach its error paths.
 * Several of these responses cannot be produced that way at all: to raise
 * {@code HttpMessageNotReadableException} you have to send JSON no client would generate,
 * and to reach the catch-all 500 a service has to fail in a way the database will not
 * arrange on request. {@code GlobalExceptionHandler} sat at 67% line coverage as a result,
 * and the untested half was precisely what a user sees when something has gone wrong.
 *
 * The controller at the bottom exists only to throw. Pointing the handler at real
 * controllers would mean mocking whichever service sits behind each one, and the test
 * would then be about those services rather than about the response.
 */
@WebMvcTest(controllers = ErrorResponseWebMvcTests.ThrowingController.class)
@Import(GlobalExceptionHandler.class)
@WithMockUser(roles = "PLANNER")
@DisplayName("Error responses")
class ErrorResponseWebMvcTests {

    @Autowired
    private MockMvc mockMvc;

    /*
     * The real security chain is kept — these responses travel through it, and a slice
     * that bypassed security would not prove what a client receives. Only the two
     * collaborators it reaches for are stubbed: the rate-limit filter records attempts
     * through AuditService, and the chain resolves bearer tokens through JwtDecoder.
     * Neither has anything to do with how an error is rendered.
     */
    @MockitoBean
    private AuditService auditService;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Nested
    @DisplayName("RFC 7807 shape")
    class ProblemShape {

        @Test
        @DisplayName("carries a type, title, status, detail and timestamp")
        void carriesTheFullProblemShape() throws Exception {
            JsonNode problem = problemFrom(get("/test-errors/illegal-argument"));

            // Clients branch on `type`; a bare status leaves them parsing prose.
            assertThat(problem.path("type").asString()).isEqualTo("https://capacity-management.dev/problems/400");
            assertThat(problem.path("title").asString()).isEqualTo("Invalid request");
            assertThat(problem.path("status").asInt()).isEqualTo(400);
            assertThat(problem.path("detail").asString()).isEqualTo("teamId must be positive");
            assertThat(problem.path("timestamp").asString()).isNotBlank();
        }
    }

    @Nested
    @DisplayName("Client mistakes")
    class ClientMistakes {

        @Test
        @DisplayName("malformed JSON is a 400, not a 500")
        void malformedJsonIsABadRequest() throws Exception {
            JsonNode problem = problemFrom(post("/test-errors/body")
                    .with(csrf())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"name\": "));

            // Without an explicit handler the catch-all answers 500 and logs a stack trace
            // for what is only a client typo.
            assertThat(problem.path("status").asInt()).isEqualTo(400);
            assertThat(problem.path("title").asString()).isEqualTo("Malformed request");
        }

        @Test
        @DisplayName("a non-numeric path variable is a 400 naming the parameter")
        void typeMismatchNamesTheParameter() throws Exception {
            JsonNode problem = problemFrom(get("/test-errors/team/not-a-number"));

            assertThat(problem.path("status").asInt()).isEqualTo(400);
            assertThat(problem.path("detail").asString()).contains("teamId");
        }

        @Test
        @DisplayName("a missing required parameter is a 400 naming it")
        void missingParameterNamesIt() throws Exception {
            JsonNode problem = problemFrom(get("/test-errors/search"));

            assertThat(problem.path("status").asInt()).isEqualTo(400);
            assertThat(problem.path("detail").asString()).contains("date");
        }

        @Test
        @DisplayName("the wrong HTTP method is a 405 naming the method")
        void wrongMethodIsMethodNotAllowed() throws Exception {
            JsonNode problem = problemFrom(post("/test-errors/illegal-argument").with(csrf()));

            assertThat(problem.path("status").asInt()).isEqualTo(405);
            assertThat(problem.path("detail").asString()).contains("POST");
        }

        @Test
        @DisplayName("the wrong content type is a 415")
        void wrongContentTypeIsUnsupportedMediaType() throws Exception {
            JsonNode problem = problemFrom(post("/test-errors/body")
                    .with(csrf())
                    .contentType(MediaType.TEXT_PLAIN)
                    .content("name=Alpha"));

            assertThat(problem.path("status").asInt()).isEqualTo(415);
        }
    }

    @Nested
    @DisplayName("Server-side failures")
    class ServerFailures {

        @Test
        @DisplayName("a concurrent edit is a 409 that tells the user what to do")
        void optimisticLockingIsAConflict() throws Exception {
            JsonNode problem = problemFrom(get("/test-errors/stale"));

            assertThat(problem.path("status").asInt()).isEqualTo(409);
            // The status alone does not tell a user their work is still on screen and can
            // be reapplied, which is the only useful thing to say here.
            assertThat(problem.path("detail").asString()).contains("Reload");
        }

        @Test
        @DisplayName("an unexpected failure is a 500 that leaks nothing")
        void unexpectedFailuresLeakNothing() throws Exception {
            JsonNode problem = problemFrom(get("/test-errors/boom"));

            assertThat(problem.path("status").asInt()).isEqualTo(500);
            // The thrown message names an internal table and a connection string. Echoing
            // an exception back to the caller is how schema details escape.
            String body = problem.toString();
            assertThat(body).doesNotContain("jdbc:");
            assertThat(body).doesNotContain("sample_table");
            assertThat(problem.path("detail").asString())
                    .isEqualTo("An unexpected error occurred. Please try again.");
        }

        @Test
        @DisplayName("a ResponseStatusException keeps its own status and reason")
        void responseStatusKeepsItsReason() throws Exception {
            JsonNode problem = problemFrom(get("/test-errors/not-found"));

            assertThat(problem.path("status").asInt()).isEqualTo(404);
            assertThat(problem.path("detail").asString()).isEqualTo("No team with id 42");
        }
    }

    private JsonNode problemFrom(RequestBuilder request) throws Exception {
        String body = mockMvc.perform(request).andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body);
    }

    /** Exists only to raise each exception the handler claims to translate. */
    @RestController
    @RequestMapping("/test-errors")
    static class ThrowingController {

        @GetMapping("/illegal-argument")
        String illegalArgument() {
            throw new IllegalArgumentException("teamId must be positive");
        }

        @GetMapping("/not-found")
        String notFound() {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No team with id 42");
        }

        @GetMapping("/stale")
        String stale() {
            throw new OptimisticLockingFailureException("Row was updated by another transaction");
        }

        @GetMapping("/boom")
        String boom() {
            throw new IllegalStateException(
                    "Connection to jdbc:postgresql://database.invalid/capacity_test failed reading sample_table");
        }

        @GetMapping("/team/{teamId}")
        String team(@PathVariable long teamId) {
            return String.valueOf(teamId);
        }

        @GetMapping("/search")
        String search(@RequestParam String date) {
            return date;
        }

        @PostMapping("/body")
        String body(@RequestBody Payload payload) {
            return payload.name();
        }

        record Payload(String name) {
        }
    }
}
