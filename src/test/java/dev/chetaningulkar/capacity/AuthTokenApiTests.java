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
 * Token authentication.
 *
 * Under HTTP Basic the password travelled on every single call, so it was replayed
 * hundreds of times a session and each one was another chance to leak it into a log or a
 * proxy. A bearer token is presented instead, and only `/api/auth/login` ever sees a
 * password.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Token authentication")
class AuthTokenApiTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();

    @LocalServerPort
    private int port;

    @Nested
    @DisplayName("signing in")
    class SigningIn {

        @Test
        @DisplayName("returns an access token, a refresh token and the identity behind them")
        void returnsTokens() {
            JsonNode tokens = objectMapper.readTree(login("admin", "admin123", 200));

            assertThat(tokens.get("accessToken").asText()).isNotBlank();
            assertThat(tokens.get("refreshToken").asText()).isNotBlank();
            assertThat(tokens.get("tokenType").asText()).isEqualTo("Bearer");
            assertThat(tokens.get("expiresIn").asLong()).isPositive();
            // The identity travels with the tokens so the browser never has to decode a
            // JWT and start treating its claims as trusted.
            assertThat(tokens.get("username").asText()).isEqualTo("admin");
            assertThat(tokens.get("canWrite").asBoolean()).isTrue();
        }

        @Test
        @DisplayName("refuses a wrong password with 401 and no token")
        void refusesBadCredentials() {
            String body = login("admin", "not-the-password", 401);

            assertThat(body).doesNotContain("accessToken");
        }

        @Test
        @DisplayName("issues a viewer a token that cannot write")
        void viewerCannotWrite() {
            JsonNode tokens = objectMapper.readTree(login("viewer", "viewer123", 200));

            assertThat(tokens.get("canWrite").asBoolean()).isFalse();
            assertThat(tokens.get("role").asText()).isEqualTo("VIEWER");
        }
    }

    @Nested
    @DisplayName("using a token")
    class UsingAToken {

        @Test
        @DisplayName("opens the API without the password being sent again")
        void bearerTokenAuthenticates() {
            String token = accessToken("admin", "admin123");

            assertThat(status("/api/teams", "Bearer " + token)).isEqualTo(200);
        }

        @Test
        @DisplayName("carries the role, so a viewer's token is refused a write")
        void tokenCarriesRole() {
            String token = accessToken("viewer", "viewer123");

            assertThat(status("/api/teams", "Bearer " + token)).isEqualTo(200);
            assertThat(postStatus("/api/teams", "{\"name\":\"Nope\"}", "Bearer " + token)).isEqualTo(403);
        }

        @Test
        @DisplayName("rejects a tampered token rather than trusting its claims")
        void rejectsTamperedToken() {
            String token = accessToken("viewer", "viewer123");
            // Flip the payload: a token is only worth anything because of its signature.
            String[] parts = token.split("\\.");
            String forged = parts[0] + "." + parts[1].substring(0, parts[1].length() - 2) + "AA." + parts[2];

            assertThat(status("/api/teams", "Bearer " + forged)).isEqualTo(401);
        }

        @Test
        @DisplayName("rejects nonsense that is not a token at all")
        void rejectsGarbage() {
            assertThat(status("/api/teams", "Bearer not-a-token")).isEqualTo(401);
        }

        @Test
        @DisplayName("still accepts Basic auth, so scripted clients keep working")
        void basicStillWorks() {
            String basic = "Basic " + Base64.getEncoder()
                    .encodeToString("admin:admin123".getBytes(StandardCharsets.UTF_8));

            assertThat(status("/api/teams", basic)).isEqualTo(200);
        }
    }

    @Nested
    @DisplayName("refreshing")
    class Refreshing {

        @Test
        @DisplayName("exchanges a refresh token for a working access token")
        void refreshesAccess() {
            JsonNode tokens = objectMapper.readTree(login("admin", "admin123", 200));
            String refreshToken = tokens.get("refreshToken").asText();

            JsonNode refreshed = objectMapper.readTree(
                    post("/api/auth/refresh", "{\"refreshToken\":\"" + refreshToken + "\"}", null, 200));

            assertThat(status("/api/teams", "Bearer " + refreshed.get("accessToken").asText())).isEqualTo(200);
        }

        @Test
        @DisplayName("refuses an access token where a refresh token belongs")
        void refusesAccessTokenAsRefresh() {
            String accessToken = accessToken("admin", "admin123");

            // Without the type check, the short lifetime that makes access tokens safe to
            // hold would buy nothing at all.
            post("/api/auth/refresh", "{\"refreshToken\":\"" + accessToken + "\"}", null, 401);
        }

        @Test
        @DisplayName("re-reads the role from the database rather than the token")
        void refreshReflectsCurrentRole() {
            String username = "temp" + System.nanoTime();
            String plannerAuth = "Basic " + Base64.getEncoder()
                    .encodeToString("admin:admin123".getBytes(StandardCharsets.UTF_8));

            String created = post("/api/users",
                    "{\"username\":\"" + username + "\",\"password\":\"a-strong-password\",\"role\":\"PLANNER\"}",
                    plannerAuth, 201);
            long userId = objectMapper.readTree(created).get("id").asLong();

            JsonNode tokens = objectMapper.readTree(login(username, "a-strong-password", 200));
            assertThat(tokens.get("canWrite").asBoolean()).isTrue();

            // Demote them, then refresh: the new token must reflect the demotion.
            post("/api/users/" + userId, "{\"role\":\"VIEWER\"}", plannerAuth, 200, "PUT");

            JsonNode refreshed = objectMapper.readTree(post("/api/auth/refresh",
                    "{\"refreshToken\":\"" + tokens.get("refreshToken").asText() + "\"}", null, 200));
            assertThat(refreshed.get("canWrite").asBoolean()).isFalse();
        }
    }

    // ---------- helpers ----------

    private String login(String username, String password, int expectedStatus) {
        return post("/api/auth/login",
                "{\"username\":\"" + username + "\",\"password\":\"" + password + "\"}",
                null, expectedStatus);
    }

    private String accessToken(String username, String password) {
        return objectMapper.readTree(login(username, password, 200)).get("accessToken").asText();
    }

    private int status(String path, String authorization) {
        return send(request(path, authorization).GET().build());
    }

    private int postStatus(String path, String body, String authorization) {
        return send(request(path, authorization).POST(HttpRequest.BodyPublishers.ofString(body)).build());
    }

    private String post(String path, String body, String authorization, int expectedStatus) {
        return post(path, body, authorization, expectedStatus, "POST");
    }

    private String post(String path, String body, String authorization, int expectedStatus, String method) {
        HttpRequest.Builder builder = request(path, authorization)
                .method(method, HttpRequest.BodyPublishers.ofString(body));
        try {
            HttpResponse<String> response = httpClient.send(builder.build(), HttpResponse.BodyHandlers.ofString());
            assertThat(response.statusCode())
                    .as("%s %s -> %s", method, path, response.body())
                    .isEqualTo(expectedStatus);
            return response.body();
        } catch (Exception e) {
            throw new IllegalStateException(method + " " + path + " failed", e);
        }
    }

    private HttpRequest.Builder request(String path, String authorization) {
        HttpRequest.Builder builder = HttpRequest
                .newBuilder(URI.create("http://localhost:" + port + path))
                .header("Content-Type", "application/json");
        if (authorization != null) {
            builder.header("Authorization", authorization);
        }
        return builder;
    }

    private int send(HttpRequest request) {
        try {
            return httpClient.send(request, HttpResponse.BodyHandlers.ofString()).statusCode();
        } catch (Exception e) {
            throw new IllegalStateException("request failed", e);
        }
    }
}
