package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.Confidence;
import dev.chetaningulkar.capacity.model.SprintCommitment;
import dev.chetaningulkar.capacity.persistence.entity.SprintCommitmentEntity;
import dev.chetaningulkar.capacity.persistence.entity.SprintEntity;
import dev.chetaningulkar.capacity.persistence.repository.SprintCommitmentRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/**
 * The commitment report a team presents at sprint planning.
 *
 * It used to be keyed in the browser by a free-text sprint name, so two people typing
 * "Sprint 14" and "sprint-14" produced two private reports of the same sprint. It is
 * keyed by sprint id here, which makes it one shared artefact.
 */
@Service
public class CommitmentService {

    private final SprintCommitmentRepository repository;
    private final SprintRepository sprintRepository;
    private final AuditService auditService;
    private final TeamAccessService teamAccessService;

    public CommitmentService(SprintCommitmentRepository repository, SprintRepository sprintRepository,
                             AuditService auditService, TeamAccessService teamAccessService) {
        this.repository = repository;
        this.sprintRepository = sprintRepository;
        this.auditService = auditService;
        this.teamAccessService = teamAccessService;
    }

    @Transactional(readOnly = true)
    public List<SprintCommitment> list(long sprintId) {
        requireSprint(sprintId);
        return repository.findBySprintIdOrderByPositionAscIdAsc(sprintId).stream()
                .map(CommitmentService::toModel)
                .toList();
    }

    @Transactional
    public SprintCommitment create(long sprintId, String teamName, String scope, double committedPoints,
                                   Confidence confidence, String remarksJira, double capacityHours,
                                   String overspill, String todoSupport, Integer position) {
        SprintEntity sprint = requireSprint(sprintId);
        SprintCommitmentEntity entity = new SprintCommitmentEntity();
        entity.setSprint(sprint);
        apply(entity, teamName, scope, committedPoints, confidence, remarksJira, capacityHours, overspill,
                todoSupport, position == null ? nextPosition(sprintId) : position);
        SprintCommitment saved = toModel(repository.save(entity));
        auditService.record("COMMITMENT_CREATED", "Sprint", sprintId,
                "team=" + saved.teamName() + " points=" + saved.committedPoints());
        return saved;
    }

    @Transactional
    public SprintCommitment update(long id, String teamName, String scope, double committedPoints,
                                   Confidence confidence, String remarksJira, double capacityHours,
                                   String overspill, String todoSupport, Integer position) {
        SprintCommitmentEntity entity = require(id);
        apply(entity, teamName, scope, committedPoints, confidence, remarksJira, capacityHours, overspill,
                todoSupport, position == null ? entity.getPosition() : position);
        SprintCommitment saved = toModel(repository.save(entity));
        auditService.record("COMMITMENT_UPDATED", "Sprint", entity.getSprint().getId(), "id=" + id);
        return saved;
    }

    @Transactional
    public void delete(long id) {
        SprintCommitmentEntity entity = require(id);
        repository.delete(entity);
        auditService.record("COMMITMENT_DELETED", "Sprint", entity.getSprint().getId(), "id=" + id);
    }

    private void apply(SprintCommitmentEntity entity, String teamName, String scope, double committedPoints,
                       Confidence confidence, String remarksJira, double capacityHours, String overspill,
                       String todoSupport, int position) {
        if (teamName == null || teamName.isBlank()) {
            throw new ResponseStatusException(BAD_REQUEST, "Team name is required");
        }
        if (committedPoints < 0) {
            throw new ResponseStatusException(BAD_REQUEST, "Committed points cannot be negative");
        }
        if (capacityHours < 0) {
            throw new ResponseStatusException(BAD_REQUEST, "Capacity hours cannot be negative");
        }
        entity.setTeamName(teamName.trim());
        entity.setScope(trimToNull(scope));
        entity.setCommittedPoints(committedPoints);
        entity.setConfidence(confidence == null ? Confidence.MEDIUM : confidence);
        entity.setRemarksJira(trimToNull(remarksJira));
        entity.setCapacityHours(capacityHours);
        entity.setOverspill(trimToNull(overspill));
        entity.setTodoSupport(trimToNull(todoSupport));
        entity.setPosition(position);
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private int nextPosition(long sprintId) {
        return repository.findBySprintIdOrderByPositionAscIdAsc(sprintId).stream()
                .mapToInt(SprintCommitmentEntity::getPosition)
                .max()
                .orElse(-1) + 1;
    }

    private SprintCommitmentEntity require(long id) {
        SprintCommitmentEntity commitment = repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "Commitment not found: " + id));
        requireSprint(commitment.getSprint().getId());
        return commitment;
    }

    private SprintEntity requireSprint(long sprintId) {
        SprintEntity sprint = sprintRepository.findById(sprintId).orElseThrow(() -> NotFound.sprint(sprintId));
        teamAccessService.requireAccess(sprint.getTeam().getId());
        return sprint;
    }

    private static SprintCommitment toModel(SprintCommitmentEntity entity) {
        return new SprintCommitment(entity.getId(), entity.getSprint().getId(), entity.getTeamName(),
                entity.getScope(), entity.getCommittedPoints(), entity.getConfidence(),
                entity.getRemarksJira(), entity.getCapacityHours(), entity.getOverspill(),
                entity.getTodoSupport(), entity.getPosition());
    }
}
