package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.api.dto.CreateHolidayRequest;
import dev.chetaningulkar.capacity.model.PublicHoliday;
import dev.chetaningulkar.capacity.persistence.entity.PublicHolidayEntity;
import dev.chetaningulkar.capacity.persistence.entity.TeamEntity;
import dev.chetaningulkar.capacity.persistence.repository.MemberActivityRepository;
import dev.chetaningulkar.capacity.persistence.repository.PublicHolidayRepository;
import dev.chetaningulkar.capacity.persistence.repository.TeamRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;

import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/**
 * Team-scoped public holidays.
 *
 * Holidays are a first-class input to the capacity calculation: a holiday inside a sprint
 * window removes a working day for every member of that team.
 */
@Service
public class HolidayService {

    private static final Logger log = LoggerFactory.getLogger(HolidayService.class);

    private final PublicHolidayRepository holidayRepository;
    private final TeamRepository teamRepository;
    private final AuditService auditService;
    private final MemberActivityRepository memberActivityRepository;
    private final TeamAccessService teamAccessService;

    public HolidayService(PublicHolidayRepository holidayRepository, TeamRepository teamRepository,
                          MemberActivityRepository memberActivityRepository,
                          AuditService auditService, TeamAccessService teamAccessService) {
        this.auditService = auditService;
        this.holidayRepository = holidayRepository;
        this.teamRepository = teamRepository;
        this.memberActivityRepository = memberActivityRepository;
        this.teamAccessService = teamAccessService;
    }

    @Transactional(readOnly = true)
    public List<PublicHoliday> listHolidays(Long teamId) {
        requireTeam(teamId);
        return holidayRepository.findByTeamIdOrderByDateAsc(teamId).stream()
                .map(HolidayService::toModel)
                .toList();
    }

    @Transactional
    public PublicHoliday addHoliday(Long teamId, CreateHolidayRequest request) {
        TeamEntity team = requireTeam(teamId);

        if (holidayRepository.existsByTeamIdAndDate(teamId, request.date())) {
            throw new ResponseStatusException(CONFLICT,
                    "A holiday already exists for this team on " + request.date());
        }

        // Capacity deducts a whole day per holiday, so leave already booked on that day
        // would be subtracted twice. The planner has to clear the entries first.
        if (memberActivityRepository.existsBySprintTeamIdAndActivityDate(teamId, request.date())) {
            throw new ResponseStatusException(CONFLICT,
                    "Leave or training is already logged on " + request.date()
                            + ". Remove those entries before marking the day a holiday.");
        }

        PublicHolidayEntity entity = new PublicHolidayEntity();
        entity.setTeam(team);
        entity.setDate(request.date());
        entity.setName(request.name().trim());

        PublicHolidayEntity saved = holidayRepository.save(entity);
        log.info("Holiday '{}' on {} added for team {}", saved.getName(), saved.getDate(), teamId);
        auditService.record("HOLIDAY_CREATED", "Team", teamId,
                "name=" + saved.getName() + " date=" + saved.getDate());
        return toModel(saved);
    }

    @Transactional
    public void deleteHoliday(Long holidayId) {
        PublicHolidayEntity holiday = holidayRepository.findById(holidayId)
                .orElseThrow(() -> NotFound.of("Holiday", holidayId));
        Long teamId = holiday.getTeam().getId();
        teamAccessService.requireAccess(teamId);
        String name = holiday.getName();
        holidayRepository.delete(holiday);
        log.info("Holiday {} deleted", holidayId);
        auditService.record("HOLIDAY_DELETED", "Team", teamId, "name=" + name + " date=" + holiday.getDate());
    }

    /**
     * Counts holidays for a team that fall on a weekday inside the given window.
     *
     * Weekend holidays are ignored because they never consume a working day, so counting
     * them would understate capacity.
     */
    @Transactional(readOnly = true)
    public long countWorkingDayHolidays(Long teamId, LocalDate start, LocalDate end) {
        if (teamId == null || start == null || end == null || end.isBefore(start)) {
            return 0;
        }
        return holidayRepository.findByTeamIdAndDateBetween(teamId, start, end).stream()
                .map(PublicHolidayEntity::getDate)
                .filter(HolidayService::isWorkingDay)
                .count();
    }

    private static boolean isWorkingDay(LocalDate date) {
        DayOfWeek day = date.getDayOfWeek();
        return day != DayOfWeek.SATURDAY && day != DayOfWeek.SUNDAY;
    }

    private TeamEntity requireTeam(Long teamId) {
        TeamEntity team = teamRepository.findById(teamId)
                .orElseThrow(() -> NotFound.team(teamId));
        teamAccessService.requireAccess(teamId);
        return team;
    }

    private static PublicHoliday toModel(PublicHolidayEntity entity) {
        return new PublicHoliday(
                entity.getId(),
                entity.getTeam().getId(),
                entity.getDate(),
                entity.getName()
        );
    }
}
