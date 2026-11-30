package dev.chetaningulkar.capacity;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Story 4.2 — the API answers at {@code /api/v1} as well as at {@code /api}.
 *
 * The behaviour worth pinning is not that the alias resolves — it is that authorisation
 * still applies through it. A rewrite placed after the security chain would leave every
 * rule written against {@code /api/**} unmatched on the versioned path, quietly opening
 * the whole surface to any signed-in user. That is the test below that matters.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("API versioning")
class ApiVersioningTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final String plannerAuth = basic("admin:admin123");
    private final String viewerAuth = basic("viewer:viewer123");

    @LocalServerPort
    private int port;

    @Nested
    @DisplayName("Both paths")
    class BothPaths {

        @Test
        @DisplayName("reach the same handler")
        void reachTheSameHandler() {
            HttpResponse<String> unversioned = get("/api/teams", plannerAuth);
            HttpResponse<String> versioned = get("/api/v1/teams", plannerAuth);

            assertThat(versioned.statusCode()).isEqualTo(200);
            assertThat(versioned.body()).isEqualTo(unversioned.body());
        }

        @Test
        @DisplayName("the unversioned form still works, so nothing broke on the day versioning arrived")
        void theUnversionedFormStillWorks() {
            assertThat(get("/api/teams", plannerAuth).statusCode()).isEqualTo(200);
        }
    }

    @Nested
    @DisplayName("Authorisation through the alias")
    class AuthorisationThroughTheAlias {

        @Test
        @DisplayName("a signed-out caller is refused on the versioned path")
        void signedOutIsRefused() {
            assertThat(get("/api/v1/teams", null).statusCode()).isEqualTo(401);
        }

        @Test
        @DisplayName("a viewer is refused the user list on the versioned path")
        void viewerCannotReadUsersThroughTheAlias() {
            // The planner-only rule is written against /api/users/**. If the rewrite ran
            // after the security chain this would answer 200 and the entire account
            // administration surface would be readable by any signed-in user.
            assertThat(get("/api/users", viewerAuth).statusCode()).isEqualTo(403);
            assertThat(get("/api/v1/users", viewerAuth).statusCode()).isEqualTo(403);
        }

        @Test
        @DisplayName("a viewer is refused a write on the versioned path")
        void viewerCannotWriteThroughTheAlias() {
            HttpRequest request = HttpRequest.newBuilder(uri("/api/v1/teams"))
                    .header("Authorization", viewerAuth)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString("{\"name\":\"Sneaky\"}"))
                    .build();

            assertThat(send(request).statusCode()).isEqualTo(403);
        }
    }

    @Nested
    @DisplayName("Unrelated paths")
    class UnrelatedPaths {

        @Test
        @DisplayName("the SPA is untouched by the rewrite")
        void theBundleIsUntouched() {
            assertThat(get("/dashboard", null).statusCode()).isEqualTo(200);
        }
    }

    private HttpResponse<String> get(String path, String auth) {
        HttpRequest.Builder builder = HttpRequest.newBuilder(uri(path)).GET();
        if (auth != null) {
            builder.header("Authorization", auth);
        }
        return send(builder.build());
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
        return "Basic " + Base64.getEncoder()
                .encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }
}
