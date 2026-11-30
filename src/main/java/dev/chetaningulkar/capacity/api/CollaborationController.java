package dev.chetaningulkar.capacity.api;

import dev.chetaningulkar.capacity.api.dto.DependencyRequest;
import dev.chetaningulkar.capacity.api.dto.WebhookRequest;
import dev.chetaningulkar.capacity.model.DependencyStatus;
import dev.chetaningulkar.capacity.model.SprintDependency;
import dev.chetaningulkar.capacity.model.Webhook;
import dev.chetaningulkar.capacity.service.DependencyService;
import dev.chetaningulkar.capacity.service.WebhookService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Cross-team dependencies (story 7.6) and outbound notifications (story 7.9).
 *
 * Together because both are about a team's relationship with the world outside it, and
 * both are administered from the same settings screen.
 */
@RestController
@RequestMapping("/api")
public class CollaborationController {

    private final DependencyService dependencyService;
    private final WebhookService webhookService;

    public CollaborationController(DependencyService dependencyService, WebhookService webhookService) {
        this.dependencyService = dependencyService;
        this.webhookService = webhookService;
    }

    @GetMapping("/teams/{teamId}/dependencies")
    public List<SprintDependency> dependencies(@PathVariable long teamId) {
        return dependencyService.forTeam(teamId);
    }

    @PostMapping("/teams/{teamId}/dependencies")
    @ResponseStatus(HttpStatus.CREATED)
    public SprintDependency raiseDependency(@PathVariable long teamId,
                                            @Valid @RequestBody DependencyRequest request) {
        return dependencyService.raise(teamId, request.blockingTeamId(), request.sprintId(),
                request.description(), request.neededBy());
    }

    @PutMapping("/dependencies/{id}/status")
    public SprintDependency setDependencyStatus(@PathVariable long id,
                                                @RequestParam DependencyStatus status) {
        return dependencyService.setStatus(id, status);
    }

    @DeleteMapping("/dependencies/{id}")
    public void deleteDependency(@PathVariable long id) {
        dependencyService.delete(id);
    }

    @GetMapping("/teams/{teamId}/webhooks")
    public List<Webhook> webhooks(@PathVariable long teamId) {
        return webhookService.list(teamId);
    }

    @PostMapping("/teams/{teamId}/webhooks")
    @ResponseStatus(HttpStatus.CREATED)
    public Webhook createWebhook(@PathVariable long teamId, @Valid @RequestBody WebhookRequest request) {
        return webhookService.create(teamId, request.label(), request.url(), request.event());
    }

    @PutMapping("/webhooks/{id}/enabled")
    public Webhook setWebhookEnabled(@PathVariable long id, @RequestParam boolean enabled) {
        return webhookService.setEnabled(id, enabled);
    }

    @DeleteMapping("/webhooks/{id}")
    public void deleteWebhook(@PathVariable long id) {
        webhookService.delete(id);
    }
}
