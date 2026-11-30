package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.BurndownPoint;
import dev.chetaningulkar.capacity.persistence.entity.BurndownPointEntity;
import dev.chetaningulkar.capacity.persistence.entity.SprintEntity;
import dev.chetaningulkar.capacity.persistence.repository.BurndownPointRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/**
 * The burndown history of a sprint.
 *
 * One point per day: recording the same date twice replaces the earlier figure rather
 * than plotting two conflicting values for one day.
 */
@Service
public class BurndownService {

    private final BurndownPointRepository repository;
    private final SprintRepository sprintRepository;
    private final AuditService auditService;
    private final TeamAccessService teamAccessService;

    public BurndownService(BurndownPointRepository repository, SprintRepository sprintRepository,
                           AuditService auditService, TeamAccessService teamAccessService) {
        this.repository = repository;
        this.sprintRepository = sprintRepository;
        this.auditService = auditService;
        this.teamAccessService = teamAccessService;
    }

    @Transactional(readOnly = true)
    public List<BurndownPoint> list(long sprintId) {
        requireSprint(sprintId);
        return repository.findBySprintIdOrderByPointDateAsc(sprintId).stream()
                .map(BurndownService::toModel)
                .toList();
    }

    @Transactional
    public BurndownPoint record(long sprintId, LocalDate date, double remainingPoints) {
        SprintEntity sprint = requireSprint(sprintId);
        if (date == null) {
            throw new ResponseStatusException(BAD_REQUEST, "Date is required");
        }
        if (remainingPoints < 0) {
            throw new ResponseStatusException(BAD_REQUEST, "Remaining points cannot be negative");
        }
        if (date.isBefore(sprint.getStartDate()) || date.isAfter(sprint.getEndDate())) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "Date " + date + " is outside the sprint window "
                            + sprint.getStartDate() + " to " + sprint.getEndDate());
        }
        BurndownPointEntity entity = repository.findBySprintIdAndPointDate(sprintId, date)
                .orElseGet(BurndownPointEntity::new);
        entity.setSprint(sprint);
        entity.setPointDate(date);
        entity.setRemainingPoints(remainingPoints);
        BurndownPoint saved = toModel(repository.save(entity));
        auditService.record("BURNDOWN_RECORDED", "Sprint", sprintId,
                "date=" + date + " remaining=" + remainingPoints);
        return saved;
    }

    @Transactional
    public void delete(long id) {
        BurndownPointEntity entity = repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "Burndown point not found: " + id));
        requireSprint(entity.getSprint().getId());
        repository.delete(entity);
        auditService.record("BURNDOWN_DELETED", "Sprint", entity.getSprint().getId(), "id=" + id);
    }

    @Transactional
    public void clear(long sprintId) {
        requireSprint(sprintId);
        repository.deleteBySprintId(sprintId);
        auditService.record("BURNDOWN_CLEARED", "Sprint", sprintId, null);
    }

    private SprintEntity requireSprint(long sprintId) {
        SprintEntity sprint = sprintRepository.findById(sprintId).orElseThrow(() -> NotFound.sprint(sprintId));
        teamAccessService.requireAccess(sprint.getTeam().getId());
        return sprint;
    }

    private static BurndownPoint toModel(BurndownPointEntity entity) {
        return new BurndownPoint(entity.getId(), entity.getSprint().getId(),
                entity.getPointDate(), entity.getRemainingPoints());
    }
}
