package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.api.dto.BackupSnapshot;
import dev.chetaningulkar.capacity.api.dto.RestoreSummary;
import dev.chetaningulkar.capacity.model.BurndownPoint;
import dev.chetaningulkar.capacity.model.Ceremony;
import dev.chetaningulkar.capacity.model.DailyCapacityOverride;
import dev.chetaningulkar.capacity.model.Member;
import dev.chetaningulkar.capacity.model.MemberActivity;
import dev.chetaningulkar.capacity.model.PublicHoliday;
import dev.chetaningulkar.capacity.model.ReservedHours;
import dev.chetaningulkar.capacity.model.RetroAction;
import dev.chetaningulkar.capacity.model.Risk;
import dev.chetaningulkar.capacity.model.Sprint;
import dev.chetaningulkar.capacity.model.SprintCommitment;
import dev.chetaningulkar.capacity.model.SprintStatus;
import dev.chetaningulkar.capacity.model.Story;
import dev.chetaningulkar.capacity.model.Team;
import dev.chetaningulkar.capacity.model.TeamSettings;
import dev.chetaningulkar.capacity.persistence.entity.BurndownPointEntity;
import dev.chetaningulkar.capacity.persistence.entity.CeremonyEntity;
import dev.chetaningulkar.capacity.persistence.entity.DailyCapacityOverrideEntity;
import dev.chetaningulkar.capacity.persistence.entity.MemberActivityEntity;
import dev.chetaningulkar.capacity.persistence.entity.MemberEntity;
import dev.chetaningulkar.capacity.persistence.entity.PublicHolidayEntity;
import dev.chetaningulkar.capacity.persistence.entity.ReservedHoursEntity;
import dev.chetaningulkar.capacity.persistence.entity.RetroActionEntity;
import dev.chetaningulkar.capacity.persistence.entity.RiskEntity;
import dev.chetaningulkar.capacity.persistence.entity.SprintCommitmentEntity;
import dev.chetaningulkar.capacity.persistence.entity.SprintEntity;
import dev.chetaningulkar.capacity.persistence.entity.StoryEntity;
import dev.chetaningulkar.capacity.persistence.entity.TeamEntity;
import dev.chetaningulkar.capacity.persistence.entity.TeamSettingsEntity;
import dev.chetaningulkar.capacity.persistence.entity.UserEntity;
import dev.chetaningulkar.capacity.persistence.repository.BurndownPointRepository;
import dev.chetaningulkar.capacity.persistence.repository.CeremonyRepository;
import dev.chetaningulkar.capacity.persistence.repository.DailyCapacityOverrideRepository;
import dev.chetaningulkar.capacity.persistence.repository.MemberActivityRepository;
import dev.chetaningulkar.capacity.persistence.repository.MemberRepository;
import dev.chetaningulkar.capacity.persistence.repository.PublicHolidayRepository;
import dev.chetaningulkar.capacity.persistence.repository.ReservedHoursRepository;
import dev.chetaningulkar.capacity.persistence.repository.RetroActionRepository;
import dev.chetaningulkar.capacity.persistence.repository.RiskRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintCommitmentRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintRepository;
import dev.chetaningulkar.capacity.persistence.repository.StoryRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintDependencyRepository;
import dev.chetaningulkar.capacity.persistence.repository.TeamRepository;
import dev.chetaningulkar.capacity.persistence.repository.WebhookRepository;
import dev.chetaningulkar.capacity.persistence.repository.TeamSettingsRepository;
import dev.chetaningulkar.capacity.persistence.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.springframework.http.HttpStatus.BAD_REQUEST;

/**
 * Exports and restores everything the server owns.
 *
 * A restore <strong>replaces</strong> the current contents rather than merging: a merge
 * would have to guess whether an incoming team is the same team as an existing one with
 * the same name, and guessing wrong silently corrupts a planner's history. Identifiers
 * are reassigned by the database on insert and remapped as the import walks the graph,
 * so a snapshot can be restored into any database regardless of what ids it already uses.
 *
 * User accounts and the audit trail are deliberately <strong>not</strong> included: a
 * backup file would otherwise carry password hashes, and a restore could erase the record
 * of who did what.
 */
@Service
public class BackupService {

    private final TeamRepository teamRepository;
    private final WorkspaceService workspaceService;
    private final SprintDependencyRepository dependencyRepository;
    private final WebhookRepository webhookRepository;
    private final TeamSettingsRepository teamSettingsRepository;
    private final MemberRepository memberRepository;
    private final SprintRepository sprintRepository;
    private final MemberActivityRepository activityRepository;
    private final CeremonyRepository ceremonyRepository;
    private final PublicHolidayRepository holidayRepository;
    private final StoryRepository storyRepository;
    private final RiskRepository riskRepository;
    private final RetroActionRepository retroActionRepository;
    private final ReservedHoursRepository reservedHoursRepository;
    private final DailyCapacityOverrideRepository overrideRepository;
    private final BurndownPointRepository burndownRepository;
    private final SprintCommitmentRepository commitmentRepository;
    private final AuditService auditService;
    private final UserRepository userRepository;

    public BackupService(WorkspaceService workspaceService,
                         SprintDependencyRepository dependencyRepository,
                         WebhookRepository webhookRepository,
                         TeamRepository teamRepository,
                         TeamSettingsRepository teamSettingsRepository,
                         MemberRepository memberRepository,
                         SprintRepository sprintRepository,
                         MemberActivityRepository activityRepository,
                         CeremonyRepository ceremonyRepository,
                         PublicHolidayRepository holidayRepository,
                         StoryRepository storyRepository,
                         RiskRepository riskRepository,
                         RetroActionRepository retroActionRepository,
                         ReservedHoursRepository reservedHoursRepository,
                         DailyCapacityOverrideRepository overrideRepository,
                         BurndownPointRepository burndownRepository,
                         SprintCommitmentRepository commitmentRepository,
                         AuditService auditService,
                         UserRepository userRepository) {
        this.userRepository = userRepository;
        this.workspaceService = workspaceService;
        this.dependencyRepository = dependencyRepository;
        this.webhookRepository = webhookRepository;
        this.teamRepository = teamRepository;
        this.teamSettingsRepository = teamSettingsRepository;
        this.memberRepository = memberRepository;
        this.sprintRepository = sprintRepository;
        this.activityRepository = activityRepository;
        this.ceremonyRepository = ceremonyRepository;
        this.holidayRepository = holidayRepository;
        this.storyRepository = storyRepository;
        this.riskRepository = riskRepository;
        this.retroActionRepository = retroActionRepository;
        this.reservedHoursRepository = reservedHoursRepository;
        this.overrideRepository = overrideRepository;
        this.burndownRepository = burndownRepository;
        this.commitmentRepository = commitmentRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public BackupSnapshot export() {
        BackupSnapshot snapshot = new BackupSnapshot(
                BackupSnapshot.CURRENT_VERSION,
                Instant.now(),
                teamRepository.findAll().stream().map(t -> new Team(t.getId(), t.getName())).toList(),
                teamSettingsRepository.findAll().stream()
                        .map(s -> new TeamSettings(s.getTeamId(), s.getFocusFactor(), s.getHoursPerDay(),
                                s.getWorkingDays(), s.getHoursPerPoint()))
                        .toList(),
                memberRepository.findAll().stream()
                        .map(m -> new Member(m.getId(), m.getTeam().getId(), m.getName(),
                                m.getAllocationPercent(), m.getRole(), m.getSkills()))
                        .toList(),
                sprintRepository.findAll().stream()
                        .map(s -> new Sprint(s.getId(), s.getTeam().getId(), s.getName(), s.getStartDate(),
                                s.getEndDate(), s.getWorkingDays(), s.getHoursPerDay(), s.getFocusFactor(),
                                s.getGoal(), s.getStatus()))
                        .toList(),
                activityRepository.findAll().stream()
                        .map(a -> new MemberActivity(a.getId(), a.getMember().getId(), a.getSprint().getId(),
                                a.getType(), a.getHours(), a.getActivityDate()))
                        .toList(),
                ceremonyRepository.findAll().stream()
                        .map(c -> new Ceremony(c.getId(), c.getSprint().getId(), c.getName(), c.getHoursPerMember()))
                        .toList(),
                holidayRepository.findAll().stream()
                        .map(h -> new PublicHoliday(h.getId(), h.getTeam().getId(), h.getDate(), h.getName()))
                        .toList(),
                storyRepository.findAll().stream()
                        .map(s -> new Story(s.getId(), s.getSprint().getId(),
                                s.getMember() == null ? null : s.getMember().getId(), s.getTitle(), s.getType(),
                                s.getStoryPoints(), s.getComplexity(), s.getStatus(), s.getAcceptance()))
                        .toList(),
                riskRepository.findAll().stream()
                        .map(r -> Risk.of(r.getId(), r.getSprint().getId(), r.getDescription(), r.getImpact(),
                                r.getProbability(), r.getMitigation()))
                        .toList(),
                retroActionRepository.findAll().stream()
                        .map(r -> new RetroAction(r.getId(), r.getSprint().getId(), r.getItem(), r.getCategory(),
                                r.getOwner(), r.isDone()))
                        .toList(),
                reservedHoursRepository.findAll().stream()
                        .map(r -> new ReservedHours(r.getId(), r.getSprint().getId(), r.getMember().getId(),
                                r.getMember().getName(), r.getHours()))
                        .toList(),
                overrideRepository.findAll().stream()
                        .map(o -> new DailyCapacityOverride(o.getId(), o.getSprint().getId(), o.getMember().getId(),
                                o.getOverrideDate(), o.getHours()))
                        .toList(),
                burndownRepository.findAll().stream()
                        .map(b -> new BurndownPoint(b.getId(), b.getSprint().getId(), b.getPointDate(),
                                b.getRemainingPoints()))
                        .toList(),
                commitmentRepository.findAll().stream()
                        .map(c -> new SprintCommitment(c.getId(), c.getSprint().getId(), c.getTeamName(),
                                c.getScope(), c.getCommittedPoints(), c.getConfidence(), c.getRemarksJira(),
                                c.getCapacityHours(), c.getOverspill(), c.getTodoSupport(), c.getPosition()))
                        .toList()
        );
        auditService.record("BACKUP_EXPORTED", "Backup", null,
                "teams=" + snapshot.teams().size() + " sprints=" + snapshot.sprints().size());
        return snapshot;
    }

    @Transactional
    public RestoreSummary restore(BackupSnapshot snapshot) {
        if (snapshot == null) {
            throw new ResponseStatusException(BAD_REQUEST, "A backup document is required");
        }
        if (snapshot.version() != BackupSnapshot.CURRENT_VERSION) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "Unsupported backup version " + snapshot.version()
                            + ": this server writes and reads version " + BackupSnapshot.CURRENT_VERSION);
        }
        deleteEverything();

        Map<Long, TeamEntity> teams = new HashMap<>();
        for (Team team : nullSafe(snapshot.teams())) {
            TeamEntity entity = new TeamEntity();
            entity.setName(team.name());
            // Restored into the *importer's* workspace, not one named in the file. A
            // snapshot is an untrusted document: honouring a workspace id from inside it
            // would let anyone who can restore write teams into another tenant.
            entity.setWorkspace(workspaceService.currentWorkspace());
            teams.put(team.id(), teamRepository.save(entity));
        }

        Map<Long, MemberEntity> members = new HashMap<>();
        for (Member member : nullSafe(snapshot.members())) {
            TeamEntity team = requireMapped(teams, member.teamId(), "team");
            MemberEntity entity = new MemberEntity();
            entity.setTeam(team);
            entity.setName(member.name());
            entity.setAllocationPercent(member.allocationPercent());
            entity.setRole(member.role());
            entity.setSkills(member.skills());
            members.put(member.id(), memberRepository.save(entity));
        }

        Map<Long, SprintEntity> sprints = new HashMap<>();
        for (Sprint sprint : nullSafe(snapshot.sprints())) {
            TeamEntity team = requireMapped(teams, sprint.teamId(), "team");
            SprintEntity entity = new SprintEntity();
            entity.setTeam(team);
            entity.setName(sprint.name());
            entity.setStartDate(sprint.startDate());
            entity.setEndDate(sprint.endDate());
            entity.setWorkingDays(sprint.workingDays());
            entity.setHoursPerDay(sprint.hoursPerDay());
            entity.setFocusFactor(sprint.focusFactor());
            entity.setGoal(sprint.goal());
            entity.setStatus(sprint.status() == null ? SprintStatus.PLANNING : sprint.status());
            sprints.put(sprint.id(), sprintRepository.save(entity));
        }

        for (TeamSettings settings : nullSafe(snapshot.teamSettings())) {
            TeamEntity team = requireMapped(teams, settings.teamId(), "team");
            TeamSettingsEntity entity = new TeamSettingsEntity();
            entity.setTeam(team);
            entity.setFocusFactor(settings.focusFactor());
            entity.setHoursPerDay(settings.hoursPerDay());
            entity.setWorkingDays(settings.workingDays());
            entity.setHoursPerPoint(settings.hoursPerPoint());
            teamSettingsRepository.save(entity);
        }

        for (MemberActivity activity : nullSafe(snapshot.activities())) {
            MemberActivityEntity entity = new MemberActivityEntity();
            entity.setMember(requireMapped(members, activity.memberId(), "member"));
            entity.setSprint(requireMapped(sprints, activity.sprintId(), "sprint"));
            entity.setType(activity.type());
            entity.setHours(activity.hours());
            entity.setActivityDate(activity.activityDate());
            activityRepository.save(entity);
        }

        for (Ceremony ceremony : nullSafe(snapshot.ceremonies())) {
            CeremonyEntity entity = new CeremonyEntity();
            entity.setSprint(requireMapped(sprints, ceremony.sprintId(), "sprint"));
            entity.setName(ceremony.name());
            entity.setHoursPerMember(ceremony.hoursPerMember());
            ceremonyRepository.save(entity);
        }

        for (PublicHoliday holiday : nullSafe(snapshot.holidays())) {
            PublicHolidayEntity entity = new PublicHolidayEntity();
            entity.setTeam(requireMapped(teams, holiday.teamId(), "team"));
            entity.setDate(holiday.date());
            entity.setName(holiday.name());
            holidayRepository.save(entity);
        }

        for (Story story : nullSafe(snapshot.stories())) {
            StoryEntity entity = new StoryEntity();
            entity.setSprint(requireMapped(sprints, story.sprintId(), "sprint"));
            entity.setMember(story.memberId() == null ? null : requireMapped(members, story.memberId(), "member"));
            entity.setTitle(story.title());
            entity.setType(story.type());
            entity.setStoryPoints(story.storyPoints());
            entity.setComplexity(story.complexity());
            entity.setStatus(story.status());
            entity.setAcceptance(story.acceptance());
            storyRepository.save(entity);
        }

        for (Risk risk : nullSafe(snapshot.risks())) {
            RiskEntity entity = new RiskEntity();
            entity.setSprint(requireMapped(sprints, risk.sprintId(), "sprint"));
            entity.setDescription(risk.description());
            entity.setImpact(risk.impact());
            entity.setProbability(risk.probability());
            entity.setMitigation(risk.mitigation());
            riskRepository.save(entity);
        }

        for (RetroAction action : nullSafe(snapshot.retroActions())) {
            RetroActionEntity entity = new RetroActionEntity();
            entity.setSprint(requireMapped(sprints, action.sprintId(), "sprint"));
            entity.setItem(action.item());
            entity.setCategory(action.category());
            entity.setOwner(action.owner());
            entity.setDone(action.done());
            retroActionRepository.save(entity);
        }

        for (ReservedHours reserved : nullSafe(snapshot.reservedHours())) {
            ReservedHoursEntity entity = new ReservedHoursEntity();
            entity.setSprint(requireMapped(sprints, reserved.sprintId(), "sprint"));
            entity.setMember(requireMapped(members, reserved.memberId(), "member"));
            entity.setHours(reserved.hours());
            reservedHoursRepository.save(entity);
        }

        for (DailyCapacityOverride override : nullSafe(snapshot.dailyCapacityOverrides())) {
            DailyCapacityOverrideEntity entity = new DailyCapacityOverrideEntity();
            entity.setSprint(requireMapped(sprints, override.sprintId(), "sprint"));
            entity.setMember(requireMapped(members, override.memberId(), "member"));
            entity.setOverrideDate(override.date());
            entity.setHours(override.hours());
            overrideRepository.save(entity);
        }

        for (BurndownPoint point : nullSafe(snapshot.burndownPoints())) {
            BurndownPointEntity entity = new BurndownPointEntity();
            entity.setSprint(requireMapped(sprints, point.sprintId(), "sprint"));
            entity.setPointDate(point.date());
            entity.setRemainingPoints(point.remainingPoints());
            burndownRepository.save(entity);
        }

        for (SprintCommitment commitment : nullSafe(snapshot.commitments())) {
            SprintCommitmentEntity entity = new SprintCommitmentEntity();
            entity.setSprint(requireMapped(sprints, commitment.sprintId(), "sprint"));
            entity.setTeamName(commitment.teamName());
            entity.setScope(commitment.scope());
            entity.setCommittedPoints(commitment.committedPoints());
            entity.setConfidence(commitment.confidence());
            entity.setRemarksJira(commitment.remarksJira());
            entity.setCapacityHours(commitment.capacityHours());
            entity.setOverspill(commitment.overspill());
            entity.setTodoSupport(commitment.todoSupport());
            entity.setPosition(commitment.position());
            commitmentRepository.save(entity);
        }

        RestoreSummary summary = new RestoreSummary(
                teams.size(),
                members.size(),
                sprints.size(),
                nullSafe(snapshot.activities()).size(),
                nullSafe(snapshot.ceremonies()).size(),
                nullSafe(snapshot.holidays()).size(),
                nullSafe(snapshot.stories()).size(),
                nullSafe(snapshot.risks()).size(),
                nullSafe(snapshot.retroActions()).size(),
                nullSafe(snapshot.reservedHours()).size(),
                nullSafe(snapshot.dailyCapacityOverrides()).size(),
                nullSafe(snapshot.burndownPoints()).size(),
                nullSafe(snapshot.commitments()).size()
        );
        auditService.record("BACKUP_RESTORED", "Backup", null,
                "teams=" + summary.teams() + " sprints=" + summary.sprints()
                        + " stories=" + summary.stories());
        return summary;
    }

    /**
     * Deletes in child-before-parent order so no foreign key is ever left dangling.
     *
     * Team memberships go first and are not restored. Every team gets a new identifier on
     * import, so a membership pointing at an old one means nothing — and rather than guess
     * which new team it was meant to be, a restricted user is left reaching no teams until
     * an administrator re-scopes them. That fails closed, which is the only safe direction
     * for an access rule.
     */
    private void deleteEverything() {
        clearTeamMemberships();
        // Cross-team dependencies and webhooks reference teams. The DDL cascades, but
        // `deleteAllInBatch` issues a bulk DELETE that the database applies before any
        // cascade JPA knows about, so leaving these behind fails the team delete on a
        // foreign key — a 409 on restore, from tables the caller never mentioned.
        //
        // Webhooks are dropped rather than restored for the same reason memberships are:
        // the URL is a credential, and a snapshot that carried it would turn every backup
        // file into a set of chat-channel keys.
        dependencyRepository.deleteAllInBatch();
        webhookRepository.deleteAllInBatch();
        reservedHoursRepository.deleteAllInBatch();
        overrideRepository.deleteAllInBatch();
        burndownRepository.deleteAllInBatch();
        commitmentRepository.deleteAllInBatch();
        storyRepository.deleteAllInBatch();
        riskRepository.deleteAllInBatch();
        retroActionRepository.deleteAllInBatch();
        activityRepository.deleteAllInBatch();
        ceremonyRepository.deleteAllInBatch();
        holidayRepository.deleteAllInBatch();
        teamSettingsRepository.deleteAllInBatch();
        sprintRepository.deleteAllInBatch();
        memberRepository.deleteAllInBatch();
        teamRepository.deleteAllInBatch();
    }

    private void clearTeamMemberships() {
        List<UserEntity> scoped = userRepository.findAll().stream()
                .filter(user -> !user.getTeamIds().isEmpty())
                .toList();
        scoped.forEach(user -> user.setTeamIds(Set.of()));
        userRepository.saveAll(scoped);
    }

    private <T> T requireMapped(Map<Long, T> mapping, Long originalId, String label) {
        T mapped = mapping.get(originalId);
        if (mapped == null) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "Backup references a " + label + " (" + originalId + ") that it does not contain");
        }
        return mapped;
    }

    private <T> List<T> nullSafe(List<T> values) {
        return values == null ? List.of() : values;
    }
}
