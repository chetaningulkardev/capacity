package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.Webhook;
import dev.chetaningulkar.capacity.model.WebhookEvent;
import dev.chetaningulkar.capacity.persistence.entity.TeamEntity;
import dev.chetaningulkar.capacity.persistence.entity.WebhookEntity;
import dev.chetaningulkar.capacity.persistence.repository.TeamRepository;
import dev.chetaningulkar.capacity.persistence.repository.WebhookRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/**
 * Story 7.9 — posts notifications to Slack or Teams.
 *
 * Both accept the same thing: a JSON body with a `text` field, POSTed to an opaque URL. No
 * vendor SDK is needed and adding one would tie the feature to whichever chat tool was
 * fashionable when it was written.
 *
 * Three deliberate constraints:
 *
 *  - **The URL is write-only.** An incoming-webhook URL is a bearer credential — anyone
 *    holding it can post into the channel. It is never returned by the API, so it cannot
 *    leak through a browser cache or a screenshot of the settings page.
 *  - **Only https, and no private addresses.** A webhook URL is user-supplied and the
 *    server fetches it, which is a server-side request forgery primitive: without this
 *    check a planner could point one at `http://169.254.169.254/` and have the application
 *    fetch its own cloud credentials.
 *  - **Delivery never fails a request.** A chat outage must not stop a sprint being
 *    closed. Failures are logged and dropped.
 */
@Service
public class WebhookService {

    private static final Logger log = LoggerFactory.getLogger(WebhookService.class);
    private static final Duration TIMEOUT = Duration.ofSeconds(5);

    private final WebhookRepository webhookRepository;
    private final TeamRepository teamRepository;
    private final TeamAccessService teamAccessService;
    private final HttpClient httpClient;

    public WebhookService(WebhookRepository webhookRepository,
                          TeamRepository teamRepository,
                          TeamAccessService teamAccessService) {
        this.webhookRepository = webhookRepository;
        this.teamRepository = teamRepository;
        this.teamAccessService = teamAccessService;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(TIMEOUT)
                // Never follow redirects: a 302 is how an allowed host hands the request
                // on to one that would have been rejected.
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
    }

    @Transactional(readOnly = true)
    public List<Webhook> list(long teamId) {
        teamAccessService.requireAccess(teamId);
        return webhookRepository.findByTeamIdOrderByIdAsc(teamId).stream()
                .map(WebhookService::toModel)
                .toList();
    }

    @Transactional
    public Webhook create(long teamId, String label, String url, WebhookEvent event) {
        teamAccessService.requireAccess(teamId);
        validateUrl(url);

        TeamEntity team = teamRepository.findById(teamId)
                .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "No team with id " + teamId));

        WebhookEntity entity = new WebhookEntity();
        entity.setTeam(team);
        entity.setLabel(label.trim());
        entity.setUrl(url.trim());
        entity.setEvent(event);
        entity.setEnabled(true);
        return toModel(webhookRepository.save(entity));
    }

    @Transactional
    public Webhook setEnabled(long id, boolean enabled) {
        WebhookEntity entity = require(id);
        teamAccessService.requireAccess(entity.getTeam().getId());
        entity.setEnabled(enabled);
        return toModel(webhookRepository.save(entity));
    }

    @Transactional
    public void delete(long id) {
        WebhookEntity entity = require(id);
        teamAccessService.requireAccess(entity.getTeam().getId());
        webhookRepository.delete(entity);
    }

    /**
     * Posts a message to every enabled webhook for an event.
     *
     * Asynchronous and silent by design. The caller is closing a sprint or saving a
     * commitment; a chat outage is not a reason to fail that, and a planner cannot act on
     * "Slack did not respond" anyway.
     */
    @Async
    public void notify(long teamId, WebhookEvent event, String message) {
        for (WebhookEntity webhook : webhookRepository.findByTeamIdAndEventAndEnabledTrue(teamId, event)) {
            post(webhook, message);
        }
    }

    private void post(WebhookEntity webhook, String message) {
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(webhook.getUrl()))
                    .header("Content-Type", "application/json")
                    .timeout(TIMEOUT)
                    .POST(HttpRequest.BodyPublishers.ofString(payload(message)))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 300) {
                // The label, never the URL: logs are the other place credentials escape.
                log.warn("Webhook '{}' responded {}", webhook.getLabel(), response.statusCode());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.warn("Webhook '{}' could not be delivered: {}", webhook.getLabel(), e.getMessage());
        }
    }

    /** Slack and Teams both render a bare `text` field, so one body serves both. */
    private static String payload(String message) {
        return "{\"text\":\"" + message.replace("\\", "\\\\").replace("\"", "\\\"") + "\"}";
    }

    /**
     * Rejects anything that is not a public https endpoint.
     *
     * The server fetches this URL, so an unchecked value is a server-side request forgery
     * hole: `http://169.254.169.254/` is the cloud metadata endpoint, and `localhost` or a
     * private range reaches services that are only reachable from inside the network and
     * therefore usually unauthenticated.
     */
    static void validateUrl(String url) {
        URI uri;
        try {
            uri = URI.create(url == null ? "" : url.trim());
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(BAD_REQUEST, "That is not a valid URL.");
        }

        if (!"https".equalsIgnoreCase(uri.getScheme())) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "Webhook URLs must use https — the URL is a credential and would otherwise travel in clear text.");
        }
        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            throw new ResponseStatusException(BAD_REQUEST, "That URL has no host.");
        }
        if (isPrivate(host)) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "That host is on a private network, which this server will not post to.");
        }
    }

    private static boolean isPrivate(String host) {
        String lower = host.toLowerCase();
        return lower.equals("localhost")
                || lower.endsWith(".localhost")
                || lower.endsWith(".internal")
                || lower.startsWith("127.")
                || lower.startsWith("10.")
                || lower.startsWith("192.168.")
                || lower.startsWith("169.254.")
                || lower.equals("0.0.0.0")
                || lower.equals("[::1]")
                // 172.16.0.0/12 — the range people forget, and the default for Docker.
                || lower.matches("^172\\.(1[6-9]|2\\d|3[01])\\..*");
    }

    private WebhookEntity require(long id) {
        return webhookRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "No webhook with id " + id));
    }

    private static Webhook toModel(WebhookEntity entity) {
        return new Webhook(
                entity.getId(),
                entity.getTeam().getId(),
                entity.getLabel(),
                entity.getEvent(),
                entity.isEnabled(),
                hint(entity.getUrl()),
                entity.getVersion());
    }

    /**
     * Enough to tell two destinations apart, not enough to post to either.
     *
     * The host plus a few trailing characters: a planner can confirm which channel is
     * configured, and somebody reading over their shoulder cannot reconstruct the URL.
     */
    private static String hint(String url) {
        try {
            URI uri = URI.create(url);
            String tail = url.length() > 6 ? url.substring(url.length() - 4) : "";
            return uri.getHost() + "/…" + tail;
        } catch (RuntimeException e) {
            return "configured";
        }
    }
}
