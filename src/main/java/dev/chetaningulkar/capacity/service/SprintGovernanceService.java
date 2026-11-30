package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.api.dto.CreateRetroActionRequest;
import dev.chetaningulkar.capacity.api.dto.CreateRiskRequest;
import dev.chetaningulkar.capacity.model.RetroAction;
import dev.chetaningulkar.capacity.model.Risk;
import dev.chetaningulkar.capacity.persistence.entity.RetroActionEntity;
import dev.chetaningulkar.capacity.persistence.entity.RiskEntity;
import dev.chetaningulkar.capacity.persistence.entity.SprintEntity;
import dev.chetaningulkar.capacity.persistence.repository.RetroActionRepository;
import dev.chetaningulkar.capacity.persistence.repository.RiskRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.springframework.http.HttpStatus.NOT_FOUND;

/**
 * Owns the risk register and retrospective actions.
 *
 * These previously lived in browser {@code localStorage}, which meant a cleared browser
 * destroyed the data and nothing was shareable across a team.
 */
@Service
public class SprintGovernanceService {

    private static final Logger log = LoggerFactory.getLogger(SprintGovernanceService.class);

    private final RiskRepository riskRepository;
    private final RetroActionRepository retroActionRepository;
    private final SprintRepository sprintRepository;
    private final AuditService auditService;
    private final TeamAccessService teamAccessService;

    public SprintGovernanceService(RiskRepository riskRepository,
                                   RetroActionRepository retroActionRepository,
                                   SprintRepository sprintRepository,
                                   AuditService auditService,
                                   TeamAccessService teamAccessService) {
        this.auditService = auditService;
        this.riskRepository = riskRepository;
        this.retroActionRepository = retroActionRepository;
        this.sprintRepository = sprintRepository;
        this.teamAccessService = teamAccessService;
    }

    // ---------------- Risks ----------------

    @Transactional(readOnly = true)
    public List<Risk> listRisks(Long sprintId) {
        requireSprint(sprintId);
        return riskRepository.findBySprintIdOrderByIdAsc(sprintId).stream()
                .map(SprintGovernanceService::toRisk)
                .toList();
    }

    @Transactional
    public Risk addRisk(Long sprintId, CreateRiskRequest request) {
        SprintEntity sprint = requireSprint(sprintId);

        RiskEntity entity = new RiskEntity();
        entity.setSprint(sprint);
        entity.setDescription(request.description().trim());
        entity.setImpact(request.impact());
        entity.setProbability(request.probability());
        entity.setMitigation(request.mitigation() == null ? "" : request.mitigation().trim());

        RiskEntity saved = riskRepository.save(entity);
        log.info("Risk {} added to sprint {}", saved.getId(), sprintId);
        auditService.record("RISK_CREATED", "Risk", saved.getId(),
                "sprint=" + sprintId + " description=" + saved.getDescription());
        return toRisk(saved);
    }

    @Transactional
    public Risk updateRisk(Long riskId, CreateRiskRequest request) {
        RiskEntity entity = riskRepository.findById(riskId)
                .orElseThrow(() -> NotFound.of("Risk", riskId));
        requireSprint(entity.getSprint().getId());

        entity.setDescription(request.description().trim());
        entity.setImpact(request.impact());
        entity.setProbability(request.probability());
        entity.setMitigation(request.mitigation() == null ? "" : request.mitigation().trim());

        RiskEntity saved = riskRepository.save(entity);
        auditService.record("RISK_UPDATED", "Risk", saved.getId(), "description=" + saved.getDescription());
        return toRisk(saved);
    }

    @Transactional
    public void deleteRisk(Long riskId) {
        RiskEntity risk = riskRepository.findById(riskId)
                .orElseThrow(() -> NotFound.of("Risk", riskId));
        requireSprint(risk.getSprint().getId());
        String description = risk.getDescription();
        riskRepository.delete(risk);
        log.info("Risk {} deleted", riskId);
        auditService.record("RISK_DELETED", "Risk", riskId, "description=" + description);
    }

    // ---------------- Retro actions ----------------

    @Transactional(readOnly = true)
    public List<RetroAction> listRetroActions(Long sprintId) {
        requireSprint(sprintId);
        return retroActionRepository.findBySprintIdOrderByIdAsc(sprintId).stream()
                .map(SprintGovernanceService::toRetroAction)
                .toList();
    }

    @Transactional
    public RetroAction addRetroAction(Long sprintId, CreateRetroActionRequest request) {
        SprintEntity sprint = requireSprint(sprintId);

        RetroActionEntity entity = new RetroActionEntity();
        entity.setSprint(sprint);
        entity.setItem(request.item().trim());
        entity.setCategory(blankTo(request.category(), "improve"));
        entity.setOwner(blankTo(request.owner(), "Unassigned"));
        entity.setDone(Boolean.TRUE.equals(request.done()));

        RetroActionEntity saved = retroActionRepository.save(entity);
        log.info("Retro action {} added to sprint {}", saved.getId(), sprintId);
        auditService.record("RETRO_ACTION_CREATED", "RetroAction", saved.getId(),
                "sprint=" + sprintId + " item=" + saved.getItem());
        return toRetroAction(saved);
    }

    @Transactional
    public RetroAction updateRetroAction(Long actionId, CreateRetroActionRequest request) {
        RetroActionEntity entity = retroActionRepository.findById(actionId)
                .orElseThrow(() -> NotFound.of("Retro action", actionId));
        requireSprint(entity.getSprint().getId());

        entity.setItem(request.item().trim());
        entity.setCategory(blankTo(request.category(), entity.getCategory()));
        entity.setOwner(blankTo(request.owner(), entity.getOwner()));
        if (request.done() != null) {
            entity.setDone(request.done());
        }

        RetroActionEntity saved = retroActionRepository.save(entity);
        auditService.record("RETRO_ACTION_UPDATED", "RetroAction", saved.getId(),
                "item=" + saved.getItem() + " done=" + saved.isDone());
        return toRetroAction(saved);
    }

    @Transactional
    public void deleteRetroAction(Long actionId) {
        RetroActionEntity action = retroActionRepository.findById(actionId)
                .orElseThrow(() -> NotFound.of("Retro action", actionId));
        requireSprint(action.getSprint().getId());
        String item = action.getItem();
        retroActionRepository.delete(action);
        log.info("Retro action {} deleted", actionId);
        auditService.record("RETRO_ACTION_DELETED", "RetroAction", actionId, "item=" + item);
    }

    // ---------------- Helpers ----------------

    private SprintEntity requireSprint(Long sprintId) {
        SprintEntity sprint = sprintRepository.findById(sprintId)
                .orElseThrow(() -> NotFound.sprint(sprintId));
        teamAccessService.requireAccess(sprint.getTeam().getId());
        return sprint;
    }

    private static String blankTo(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value.trim();
    }

    private static Risk toRisk(RiskEntity entity) {
        return Risk.of(
                entity.getId(),
                entity.getSprint().getId(),
                entity.getDescription(),
                entity.getImpact(),
                entity.getProbability(),
                entity.getMitigation()
        );
    }

    private static RetroAction toRetroAction(RetroActionEntity entity) {
        return new RetroAction(
                entity.getId(),
                entity.getSprint().getId(),
                entity.getItem(),
                entity.getCategory(),
                entity.getOwner(),
                entity.isDone()
        );
    }
}
