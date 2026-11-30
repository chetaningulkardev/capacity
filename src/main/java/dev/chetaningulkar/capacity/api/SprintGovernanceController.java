package dev.chetaningulkar.capacity.api;

import dev.chetaningulkar.capacity.api.dto.CreateRetroActionRequest;
import dev.chetaningulkar.capacity.api.dto.CreateRiskRequest;
import dev.chetaningulkar.capacity.model.RetroAction;
import dev.chetaningulkar.capacity.model.Risk;
import dev.chetaningulkar.capacity.service.SprintGovernanceService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Risk register and retrospective actions — sprint-scoped governance data.
 */
@RestController
@RequestMapping("/api")
public class SprintGovernanceController {

    private final SprintGovernanceService governanceService;

    public SprintGovernanceController(SprintGovernanceService governanceService) {
        this.governanceService = governanceService;
    }

    // ---------------- Risks ----------------

    @GetMapping("/sprints/{sprintId}/risks")
    public List<Risk> listRisks(@PathVariable Long sprintId) {
        return governanceService.listRisks(sprintId);
    }

    @PostMapping("/sprints/{sprintId}/risks")
    @ResponseStatus(HttpStatus.CREATED)
    public Risk addRisk(@PathVariable Long sprintId, @Valid @RequestBody CreateRiskRequest request) {
        return governanceService.addRisk(sprintId, request);
    }

    @PutMapping("/risks/{riskId}")
    public Risk updateRisk(@PathVariable Long riskId, @Valid @RequestBody CreateRiskRequest request) {
        return governanceService.updateRisk(riskId, request);
    }

    @DeleteMapping("/risks/{riskId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteRisk(@PathVariable Long riskId) {
        governanceService.deleteRisk(riskId);
    }

    // ---------------- Retro actions ----------------

    @GetMapping("/sprints/{sprintId}/retro-actions")
    public List<RetroAction> listRetroActions(@PathVariable Long sprintId) {
        return governanceService.listRetroActions(sprintId);
    }

    @PostMapping("/sprints/{sprintId}/retro-actions")
    @ResponseStatus(HttpStatus.CREATED)
    public RetroAction addRetroAction(@PathVariable Long sprintId,
                                      @Valid @RequestBody CreateRetroActionRequest request) {
        return governanceService.addRetroAction(sprintId, request);
    }

    @PutMapping("/retro-actions/{actionId}")
    public RetroAction updateRetroAction(@PathVariable Long actionId,
                                         @Valid @RequestBody CreateRetroActionRequest request) {
        return governanceService.updateRetroAction(actionId, request);
    }

    @DeleteMapping("/retro-actions/{actionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteRetroAction(@PathVariable Long actionId) {
        governanceService.deleteRetroAction(actionId);
    }
}

