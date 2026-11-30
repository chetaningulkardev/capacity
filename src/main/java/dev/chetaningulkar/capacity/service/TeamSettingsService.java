package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.TeamSettings;
import dev.chetaningulkar.capacity.persistence.entity.TeamEntity;
import dev.chetaningulkar.capacity.persistence.entity.TeamSettingsEntity;
import dev.chetaningulkar.capacity.persistence.repository.TeamRepository;
import dev.chetaningulkar.capacity.persistence.repository.TeamSettingsRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import static org.springframework.http.HttpStatus.BAD_REQUEST;

/**
 * Owns a team's planning defaults.
 *
 * These were global, per-browser "System Preferences", which meant two planners could
 * derive different numbers from identical server data. A team that has never saved
 * settings gets the documented defaults rather than a 404, so every caller can rely on
 * getting a usable answer.
 */
@Service
public class TeamSettingsService {

    public static final double DEFAULT_HOURS_PER_DAY = 8.0;
    public static final int DEFAULT_WORKING_DAYS = 10;
    public static final double DEFAULT_HOURS_PER_POINT = 6.0;

    private final TeamSettingsRepository repository;
    private final TeamRepository teamRepository;
    private final AuditService auditService;
    private final TeamAccessService teamAccessService;

    public TeamSettingsService(TeamSettingsRepository repository, TeamRepository teamRepository,
                               AuditService auditService, TeamAccessService teamAccessService) {
        this.repository = repository;
        this.teamRepository = teamRepository;
        this.auditService = auditService;
        this.teamAccessService = teamAccessService;
    }

    @Transactional(readOnly = true)
    public TeamSettings get(long teamId) {
        requireTeam(teamId);
        return repository.findById(teamId)
                .map(TeamSettingsService::toModel)
                .orElseGet(() -> defaults(teamId));
    }

    @Transactional
    public TeamSettings save(long teamId, double focusFactor, double hoursPerDay, int workingDays, double hoursPerPoint) {
        TeamEntity team = requireTeam(teamId);
        validate(focusFactor, hoursPerDay, workingDays, hoursPerPoint);
        TeamSettingsEntity entity = repository.findById(teamId).orElseGet(TeamSettingsEntity::new);
        entity.setTeam(team);
        entity.setFocusFactor(focusFactor);
        entity.setHoursPerDay(hoursPerDay);
        entity.setWorkingDays(workingDays);
        entity.setHoursPerPoint(hoursPerPoint);
        TeamSettings saved = toModel(repository.save(entity));
        auditService.record("TEAM_SETTINGS_SAVED", "Team", teamId,
                "focusFactor=" + focusFactor + " hoursPerDay=" + hoursPerDay
                        + " workingDays=" + workingDays + " hoursPerPoint=" + hoursPerPoint);
        return saved;
    }

    public static TeamSettings defaults(long teamId) {
        return new TeamSettings(teamId, CapacityPlanningService.DEFAULT_FOCUS_FACTOR,
                DEFAULT_HOURS_PER_DAY, DEFAULT_WORKING_DAYS, DEFAULT_HOURS_PER_POINT);
    }

    private TeamEntity requireTeam(long teamId) {
        TeamEntity team = teamRepository.findById(teamId).orElseThrow(() -> NotFound.team(teamId));
        teamAccessService.requireAccess(teamId);
        return team;
    }

    /**
     * Mirrors the CHECK constraints on {@code team_settings} so an invalid value is
     * rejected with a readable message instead of a database integrity error.
     */
    private void validate(double focusFactor, double hoursPerDay, int workingDays, double hoursPerPoint) {
        if (focusFactor <= 0 || focusFactor > 1) {
            throw new ResponseStatusException(BAD_REQUEST, "Focus factor must be between 0 and 1");
        }
        if (hoursPerDay <= 0) {
            throw new ResponseStatusException(BAD_REQUEST, "Hours per day must be greater than 0");
        }
        if (workingDays < 1) {
            throw new ResponseStatusException(BAD_REQUEST, "Working days must be at least 1");
        }
        if (hoursPerPoint <= 0) {
            throw new ResponseStatusException(BAD_REQUEST, "Hours per point must be greater than 0");
        }
    }

    private static TeamSettings toModel(TeamSettingsEntity entity) {
        return new TeamSettings(entity.getTeamId(), entity.getFocusFactor(), entity.getHoursPerDay(),
                entity.getWorkingDays(), entity.getHoursPerPoint());
    }
}
