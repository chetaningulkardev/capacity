package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.DependencyStatus;
import dev.chetaningulkar.capacity.model.SprintDependency;
import dev.chetaningulkar.capacity.model.WebhookEvent;
import dev.chetaningulkar.capacity.persistence.entity.SprintDependencyEntity;
import dev.chetaningulkar.capacity.persistence.entity.TeamEntity;
import dev.chetaningulkar.capacity.persistence.repository.SprintDependencyRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintRepository;
import dev.chetaningulkar.capacity.persistence.repository.TeamRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/**
 * Story 7.6 — what one team is waiting on from another.
 *
 * Recorded from the **blocked** side. A team is rarely motivated to write down work it is
 * holding up, so a board built the other way round stays empty and everybody concludes the
 * feature does not work.
 *
 * The team being blocked is notified when a claim is raised against them, because the
 * failure mode this exists to prevent is a dependency nobody outside the blocked team
 * knows about until the sprint review.
 */
@Service
public class DependencyService {

    private final SprintDependencyRepository dependencyRepository;
    private final TeamRepository teamRepository;
    private final SprintRepository sprintRepository;
    private final TeamAccessService teamAccessService;
    private final WebhookService webhookService;
    private final AuditService auditService;

    public DependencyService(SprintDependencyRepository dependencyRepository,
                             TeamRepository teamRepository,
                             SprintRepository sprintRepository,
                             TeamAccessService teamAccessService,
                             WebhookService webhookService,
                             AuditService auditService) {
        this.dependencyRepository = dependencyRepository;
        this.teamRepository = teamRepository;
        this.sprintRepository = sprintRepository;
        this.teamAccessService = teamAccessService;
        this.webhookService = webhookService;
        this.auditService = auditService;
    }

    /** Everything touching this team, in both directions. */
    @Transactional(readOnly = true)
    public List<SprintDependency> forTeam(long teamId) {
        teamAccessService.requireAccess(teamId);
        return dependencyRepository.findForTeam(teamId).stream()
                .map(DependencyService::toModel)
                .toList();
    }

    @Transactional
    public SprintDependency raise(long blockedTeamId, long blockingTeamId, Long sprintId,
                                  String description, LocalDate neededBy) {
        // Access is checked on the *blocked* team only. Raising a dependency is a
        // statement about your own team's situation; requiring access to the other team
        // would mean you could only report being blocked by teams you can already edit,
        // which is exactly backwards.
        teamAccessService.requireAccess(blockedTeamId);

        if (blockedTeamId == blockingTeamId) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "A team cannot depend on itself — that is a task, not a dependency.");
        }
        if (description == null || description.isBlank()) {
            throw new ResponseStatusException(BAD_REQUEST, "Describe what you are waiting for.");
        }

        SprintDependencyEntity entity = new SprintDependencyEntity();
        entity.setBlockedTeam(requireTeam(blockedTeamId));
        entity.setBlockingTeam(requireTeam(blockingTeamId));
        entity.setDescription(description.trim());
        entity.setNeededBy(neededBy);
        entity.setStatus(DependencyStatus.OPEN);
        if (sprintId != null) {
            entity.setSprint(sprintRepository.findById(sprintId).orElseThrow(
                    () -> new ResponseStatusException(NOT_FOUND, "No sprint with id " + sprintId)));
        }

        SprintDependencyEntity saved = dependencyRepository.save(entity);
        auditService.record("DEPENDENCY_RAISED", "Dependency", saved.getId(),
                saved.getBlockedTeam().getName() + " is blocked by " + saved.getBlockingTeam().getName());

        // Told, not left to notice. The whole failure mode here is a dependency nobody
        // outside the blocked team hears about until the review.
        webhookService.notify(blockingTeamId, WebhookEvent.DEPENDENCY_RAISED,
                saved.getBlockedTeam().getName() + " is blocked on you: " + saved.getDescription());

        return toModel(saved);
    }

    @Transactional
    public SprintDependency setStatus(long id, DependencyStatus status) {
        SprintDependencyEntity entity = dependencyRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "No dependency with id " + id));

        // Either side may close it: the blocking team knows when they have delivered, and
        // the blocked team knows when they no longer need it.
        boolean permitted = teamAccessService.canAccess(entity.getBlockedTeam().getId())
                || teamAccessService.canAccess(entity.getBlockingTeam().getId());
        if (!permitted) {
            teamAccessService.requireAccess(entity.getBlockedTeam().getId());
        }

        entity.setStatus(status);
        SprintDependencyEntity saved = dependencyRepository.save(entity);
        auditService.record("DEPENDENCY_" + status, "Dependency", id, saved.getDescription());
        return toModel(saved);
    }

    @Transactional
    public void delete(long id) {
        SprintDependencyEntity entity = dependencyRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "No dependency with id " + id));
        teamAccessService.requireAccess(entity.getBlockedTeam().getId());
        dependencyRepository.delete(entity);
        auditService.record("DEPENDENCY_DELETED", "Dependency", id, entity.getDescription());
    }

    private TeamEntity requireTeam(long teamId) {
        return teamRepository.findById(teamId)
                .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "No team with id " + teamId));
    }

    private static SprintDependency toModel(SprintDependencyEntity entity) {
        return new SprintDependency(
                entity.getId(),
                entity.getBlockedTeam().getId(),
                entity.getBlockedTeam().getName(),
                entity.getBlockingTeam().getId(),
                entity.getBlockingTeam().getName(),
                entity.getSprint() == null ? null : entity.getSprint().getId(),
                entity.getDescription(),
                entity.getNeededBy(),
                entity.getStatus(),
                entity.getVersion());
    }
}
