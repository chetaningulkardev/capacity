package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.DailyCapacityOverride;
import dev.chetaningulkar.capacity.model.ReservedHours;
import dev.chetaningulkar.capacity.persistence.entity.DailyCapacityOverrideEntity;
import dev.chetaningulkar.capacity.persistence.entity.MemberEntity;
import dev.chetaningulkar.capacity.persistence.entity.ReservedHoursEntity;
import dev.chetaningulkar.capacity.persistence.entity.SprintEntity;
import dev.chetaningulkar.capacity.persistence.repository.DailyCapacityOverrideRepository;
import dev.chetaningulkar.capacity.persistence.repository.MemberRepository;
import dev.chetaningulkar.capacity.persistence.repository.ReservedHoursRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.DayOfWeek;
import java.util.List;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/**
 * Owns the two per-member adjustments that alter a sprint's real capacity: hours reserved
 * for support or BAU, and a per-day override of the sprint's standard hours.
 *
 * Both used to be typed into the browser and stored in {@code localStorage}, where the
 * capacity engine never saw them — the Daily Capacity grid changed no real number, and
 * reserved hours were subtracted only in the UI, so the Team Capacity page and the
 * exported CSV disagreed. They are inputs to
 * {@link CapacityPlanningService#calculateSprintCapacity(long)} now.
 */
@Service
public class CapacityAdjustmentService {

    private final ReservedHoursRepository reservedHoursRepository;
    private final DailyCapacityOverrideRepository overrideRepository;
    private final SprintRepository sprintRepository;
    private final MemberRepository memberRepository;
    private final AuditService auditService;
    private final TeamAccessService teamAccessService;

    public CapacityAdjustmentService(ReservedHoursRepository reservedHoursRepository,
                                     DailyCapacityOverrideRepository overrideRepository,
                                     SprintRepository sprintRepository,
                                     MemberRepository memberRepository,
                                     AuditService auditService,
                                     TeamAccessService teamAccessService) {
        this.reservedHoursRepository = reservedHoursRepository;
        this.overrideRepository = overrideRepository;
        this.sprintRepository = sprintRepository;
        this.memberRepository = memberRepository;
        this.auditService = auditService;
        this.teamAccessService = teamAccessService;
    }

    // ============= RESERVED HOURS =============

    @Transactional(readOnly = true)
    public List<ReservedHours> listReservedHours(long sprintId) {
        requireSprint(sprintId);
        return reservedHoursRepository.findBySprintIdOrderByIdAsc(sprintId).stream()
                .map(CapacityAdjustmentService::toModel)
                .toList();
    }

    /**
     * Sets a member's reserved hours for a sprint, replacing any existing figure.
     *
     * Upsert rather than insert because the unique constraint on
     * {@code (sprint_id, member_id)} makes a second insert an error the user cannot act
     * on: editing the number is what they meant.
     */
    @Transactional
    public ReservedHours setReservedHours(long sprintId, long memberId, double hours) {
        SprintEntity sprint = requireSprint(sprintId);
        MemberEntity member = requireMemberOfSprintTeam(memberId, sprint);
        if (hours < 0) {
            throw new ResponseStatusException(BAD_REQUEST, "Reserved hours cannot be negative");
        }
        ReservedHoursEntity entity = reservedHoursRepository
                .findBySprintIdAndMemberId(sprintId, memberId)
                .orElseGet(ReservedHoursEntity::new);
        entity.setSprint(sprint);
        entity.setMember(member);
        entity.setHours(hours);
        ReservedHours saved = toModel(reservedHoursRepository.save(entity));
        auditService.record("RESERVED_HOURS_SET", "Sprint", sprintId,
                "member=" + member.getName() + " hours=" + hours);
        return saved;
    }

    @Transactional
    public void deleteReservedHours(long id) {
        ReservedHoursEntity entity = reservedHoursRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "Reserved hours not found: " + id));
        requireSprint(entity.getSprint().getId());
        reservedHoursRepository.delete(entity);
        auditService.record("RESERVED_HOURS_DELETED", "Sprint", entity.getSprint().getId(), "id=" + id);
    }

    // ============= DAILY OVERRIDES =============

    @Transactional(readOnly = true)
    public List<DailyCapacityOverride> listOverrides(long sprintId) {
        requireSprint(sprintId);
        return overrideRepository.findBySprintIdOrderByOverrideDateAsc(sprintId).stream()
                .map(CapacityAdjustmentService::toModel)
                .toList();
    }

    @Transactional
    public DailyCapacityOverride setOverride(long sprintId, long memberId, LocalDate date, double hours) {
        SprintEntity sprint = requireSprint(sprintId);
        MemberEntity member = requireMemberOfSprintTeam(memberId, sprint);
        if (date == null) {
            throw new ResponseStatusException(BAD_REQUEST, "Override date is required");
        }
        if (hours < 0) {
            throw new ResponseStatusException(BAD_REQUEST, "Override hours cannot be negative");
        }
        // An override outside the sprint window would change a day the sprint never
        // planned to use, so the number would be invisible in every report.
        if (date.isBefore(sprint.getStartDate()) || date.isAfter(sprint.getEndDate())) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "Override date " + date + " is outside the sprint window "
                            + sprint.getStartDate() + " to " + sprint.getEndDate());
        }
        DayOfWeek day = date.getDayOfWeek();
        if (day == DayOfWeek.SATURDAY || day == DayOfWeek.SUNDAY) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "Override date " + date + " is not a working day");
        }
        DailyCapacityOverrideEntity entity = overrideRepository
                .findBySprintIdAndMemberIdAndOverrideDate(sprintId, memberId, date)
                .orElseGet(DailyCapacityOverrideEntity::new);
        entity.setSprint(sprint);
        entity.setMember(member);
        entity.setOverrideDate(date);
        entity.setHours(hours);
        DailyCapacityOverride saved = toModel(overrideRepository.save(entity));
        auditService.record("DAILY_OVERRIDE_SET", "Sprint", sprintId,
                "member=" + member.getName() + " date=" + date + " hours=" + hours);
        return saved;
    }

    @Transactional
    public void deleteOverride(long id) {
        DailyCapacityOverrideEntity entity = overrideRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "Daily override not found: " + id));
        requireSprint(entity.getSprint().getId());
        overrideRepository.delete(entity);
        auditService.record("DAILY_OVERRIDE_DELETED", "Sprint", entity.getSprint().getId(), "id=" + id);
    }

    private SprintEntity requireSprint(long sprintId) {
        SprintEntity sprint = sprintRepository.findById(sprintId).orElseThrow(() -> NotFound.sprint(sprintId));
        teamAccessService.requireAccess(sprint.getTeam().getId());
        return sprint;
    }

    private MemberEntity requireMemberOfSprintTeam(long memberId, SprintEntity sprint) {
        MemberEntity member = memberRepository.findById(memberId)
                .orElseThrow(() -> NotFound.member(memberId));
        if (!member.getTeam().getId().equals(sprint.getTeam().getId())) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "Member " + memberId + " does not belong to the team running sprint " + sprint.getId());
        }
        return member;
    }

    private static ReservedHours toModel(ReservedHoursEntity entity) {
        return new ReservedHours(entity.getId(), entity.getSprint().getId(), entity.getMember().getId(),
                entity.getMember().getName(), entity.getHours());
    }

    private static DailyCapacityOverride toModel(DailyCapacityOverrideEntity entity) {
        return new DailyCapacityOverride(entity.getId(), entity.getSprint().getId(), entity.getMember().getId(),
                entity.getOverrideDate(), entity.getHours());
    }
}
