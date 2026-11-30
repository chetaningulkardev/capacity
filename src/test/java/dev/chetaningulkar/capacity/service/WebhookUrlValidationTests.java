package dev.chetaningulkar.capacity.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Story 7.9 — the checks on a webhook URL before the server will fetch it.
 *
 * This is a server-side request forgery surface: the URL is supplied by a user and
 * retrieved by the server, from inside the network. Without these checks a planner — or
 * anyone who compromised a planner account — could point a webhook at the cloud metadata
 * endpoint and have the application fetch its own credentials, or sweep internal services
 * that are unauthenticated precisely because they are unreachable from outside.
 *
 * Unit-level rather than through the API, because the interesting cases are the hosts that
 * must be refused and enumerating them over HTTP would be slow for no added confidence.
 */
@DisplayName("Webhook URL validation")
class WebhookUrlValidationTests {

    @Nested
    @DisplayName("Refuses")
    class Refuses {

        @ParameterizedTest
        @ValueSource(strings = {
                "http://hooks.slack.com/services/abc",
                "ftp://hooks.slack.com/services/abc"
        })
        @DisplayName("anything that is not https, because the URL is a credential")
        void nonHttps(String url) {
            assertThatThrownBy(() -> WebhookService.validateUrl(url))
                    .isInstanceOf(ResponseStatusException.class)
                    .hasMessageContaining("https");
        }

        @ParameterizedTest
        @ValueSource(strings = {
                "https://169.254.169.254/latest/meta-data/",
                "https://localhost/hook",
                "https://127.0.0.1/hook",
                "https://10.0.0.5/hook",
                "https://192.168.1.10/hook",
                "https://172.16.0.5/hook",
                "https://172.31.255.1/hook",
                "https://redis.internal/hook"
        })
        @DisplayName("private and link-local hosts the server can reach but the internet cannot")
        void privateHosts(String url) {
            // 169.254.169.254 is the cloud metadata endpoint: unauthenticated, and holding
            // the instance's own credentials. It is the first address an attacker tries.
            assertThatThrownBy(() -> WebhookService.validateUrl(url))
                    .isInstanceOf(ResponseStatusException.class)
                    .hasMessageContaining("private network");
        }

        @Test
        @DisplayName("a URL with no host at all")
        void noHost() {
            assertThatThrownBy(() -> WebhookService.validateUrl("https:///hook"))
                    .isInstanceOf(ResponseStatusException.class);
        }

        @Test
        @DisplayName("null and blank")
        void nullAndBlank() {
            assertThatThrownBy(() -> WebhookService.validateUrl(null))
                    .isInstanceOf(ResponseStatusException.class);
            assertThatThrownBy(() -> WebhookService.validateUrl("   "))
                    .isInstanceOf(ResponseStatusException.class);
        }
    }

    @Nested
    @DisplayName("Accepts")
    class Accepts {

        @ParameterizedTest
        @ValueSource(strings = {
                "https://hooks.slack.com/services/T00/B00/XXXX",
                "https://outlook.office.com/webhook/abc-def/IncomingWebhook/ghi",
                "https://example.com/hook"
        })
        @DisplayName("the real Slack and Teams endpoints")
        void realEndpoints(String url) {
            assertThatCode(() -> WebhookService.validateUrl(url)).doesNotThrowAnyException();
        }

        @Test
        @DisplayName("a public host that merely starts with digits resembling a private range")
        void publicHostThatLooksPrivate() {
            // 172.15 and 172.32 are public: the private block is 172.16.0.0/12, not all of
            // 172.*. Over-blocking here would refuse legitimate destinations.
            assertThatCode(() -> WebhookService.validateUrl("https://172.15.0.1/hook"))
                    .doesNotThrowAnyException();
            assertThatCode(() -> WebhookService.validateUrl("https://172.32.0.1/hook"))
                    .doesNotThrowAnyException();
        }
    }
}
