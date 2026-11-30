package dev.chetaningulkar.capacity.api;

import dev.chetaningulkar.capacity.api.dto.BurndownPointRequest;
import dev.chetaningulkar.capacity.api.dto.CommitmentRequest;
import dev.chetaningulkar.capacity.api.dto.DailyOverrideRequest;
import dev.chetaningulkar.capacity.api.dto.ReservedHoursRequest;
import dev.chetaningulkar.capacity.api.dto.TeamSettingsRequest;
import dev.chetaningulkar.capacity.model.BurndownPoint;
import dev.chetaningulkar.capacity.model.DailyCapacityOverride;
import dev.chetaningulkar.capacity.model.ReservedHours;
import dev.chetaningulkar.capacity.model.SprintCommitment;
import dev.chetaningulkar.capacity.model.TeamSettings;
import dev.chetaningulkar.capacity.service.BurndownService;
import dev.chetaningulkar.capacity.service.CapacityAdjustmentService;
import dev.chetaningulkar.capacity.service.CommitmentService;
import dev.chetaningulkar.capacity.service.TeamSettingsService;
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
 * The planning data that used to live in browser {@code localStorage}: team defaults,
 * reserved hours, per-day capacity overrides, burndown history and the commitment report.
 */
@RestController
@RequestMapping("/api")
public class SprintPlanningController {

    private final TeamSettingsService teamSettingsService;
    private final CapacityAdjustmentService adjustmentService;
    private final BurndownService burndownService;
    private final CommitmentService commitmentService;

    public SprintPlanningController(TeamSettingsService teamSettingsService,
                                    CapacityAdjustmentService adjustmentService,
                                    BurndownService burndownService,
                                    CommitmentService commitmentService) {
        this.teamSettingsService = teamSettingsService;
        this.adjustmentService = adjustmentService;
        this.burndownService = burndownService;
        this.commitmentService = commitmentService;
    }

    // ============= TEAM SETTINGS =============

    @GetMapping("/teams/{teamId}/settings")
    public TeamSettings getTeamSettings(@PathVariable long teamId) {
        return teamSettingsService.get(teamId);
    }

    @PutMapping("/teams/{teamId}/settings")
    public TeamSettings saveTeamSettings(@PathVariable long teamId, @Valid @RequestBody TeamSettingsRequest request) {
        return teamSettingsService.save(teamId, request.focusFactor(), request.hoursPerDay(),
                request.workingDays(), request.hoursPerPoint());
    }

    // ============= RESERVED HOURS =============

    @GetMapping("/sprints/{sprintId}/reserved-hours")
    public List<ReservedHours> listReservedHours(@PathVariable long sprintId) {
        return adjustmentService.listReservedHours(sprintId);
    }

    @PutMapping("/sprints/{sprintId}/reserved-hours")
    public ReservedHours setReservedHours(@PathVariable long sprintId,
                                          @Valid @RequestBody ReservedHoursRequest request) {
        return adjustmentService.setReservedHours(sprintId, request.memberId(), request.hours());
    }

    @DeleteMapping("/reserved-hours/{id}")
    public void deleteReservedHours(@PathVariable long id) {
        adjustmentService.deleteReservedHours(id);
    }

    // ============= DAILY CAPACITY OVERRIDES =============

    @GetMapping("/sprints/{sprintId}/daily-capacity")
    public List<DailyCapacityOverride> listOverrides(@PathVariable long sprintId) {
        return adjustmentService.listOverrides(sprintId);
    }

    @PutMapping("/sprints/{sprintId}/daily-capacity")
    public DailyCapacityOverride setOverride(@PathVariable long sprintId,
                                             @Valid @RequestBody DailyOverrideRequest request) {
        return adjustmentService.setOverride(sprintId, request.memberId(), request.date(), request.hours());
    }

    @DeleteMapping("/daily-capacity/{id}")
    public void deleteOverride(@PathVariable long id) {
        adjustmentService.deleteOverride(id);
    }

    // ============= BURNDOWN =============

    @GetMapping("/sprints/{sprintId}/burndown")
    public List<BurndownPoint> listBurndown(@PathVariable long sprintId) {
        return burndownService.list(sprintId);
    }

    @PutMapping("/sprints/{sprintId}/burndown")
    public BurndownPoint recordBurndown(@PathVariable long sprintId, @Valid @RequestBody BurndownPointRequest request) {
        return burndownService.record(sprintId, request.date(), request.remainingPoints());
    }

    @DeleteMapping("/sprints/{sprintId}/burndown")
    public void clearBurndown(@PathVariable long sprintId) {
        burndownService.clear(sprintId);
    }

    @DeleteMapping("/burndown/{id}")
    public void deleteBurndownPoint(@PathVariable long id) {
        burndownService.delete(id);
    }

    // ============= COMMITMENTS =============

    @GetMapping("/sprints/{sprintId}/commitments")
    public List<SprintCommitment> listCommitments(@PathVariable long sprintId) {
        return commitmentService.list(sprintId);
    }

    @PostMapping("/sprints/{sprintId}/commitments")
    @ResponseStatus(HttpStatus.CREATED)
    public SprintCommitment createCommitment(@PathVariable long sprintId,
                                             @Valid @RequestBody CommitmentRequest request) {
        return commitmentService.create(sprintId, request.teamName(), request.scope(),
                orZero(request.committedPoints()), request.confidence(), request.remarksJira(),
                orZero(request.capacityHours()), request.overspill(), request.todoSupport(), request.position());
    }

    @PutMapping("/commitments/{id}")
    public SprintCommitment updateCommitment(@PathVariable long id, @Valid @RequestBody CommitmentRequest request) {
        return commitmentService.update(id, request.teamName(), request.scope(),
                orZero(request.committedPoints()), request.confidence(), request.remarksJira(),
                orZero(request.capacityHours()), request.overspill(), request.todoSupport(), request.position());
    }

    @DeleteMapping("/commitments/{id}")
    public void deleteCommitment(@PathVariable long id) {
        commitmentService.delete(id);
    }

    private static double orZero(Double value) {
        return value == null ? 0.0 : value;
    }
}
