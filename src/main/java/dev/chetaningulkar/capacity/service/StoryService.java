package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.api.dto.StoryRequest;
import dev.chetaningulkar.capacity.model.Story;
import dev.chetaningulkar.capacity.model.StoryStatus;
import org.springframework.beans.factory.ObjectProvider;
import dev.chetaningulkar.capacity.model.CommitmentLevel;
import dev.chetaningulkar.capacity.model.StorySummary;
import dev.chetaningulkar.capacity.persistence.entity.MemberEntity;
import dev.chetaningulkar.capacity.persistence.entity.SprintEntity;
import dev.chetaningulkar.capacity.persistence.entity.StoryEntity;
import dev.chetaningulkar.capacity.persistence.repository.MemberRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintRepository;
import dev.chetaningulkar.capacity.persistence.repository.StoryRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

/**
 * Owns sprint stories.
 *
 * These previously lived in browser {@code localStorage} under {@code stories_<sprintId>},
 * which meant the Velocity Trend and Burndown pages — two headline features — were
 * computed from data that vanished when a browser was cleared.
 *
 * Sprint totals are <strong>derived</strong> here rather than stored, for the same reason
 * capacity is: a commitment figure that is typed in separately can disagree with the
 * stories it claims to summarise.
 */
@Service
public class StoryService {

    private static final Logger log = LoggerFactory.getLogger(StoryService.class);

    private final StoryRepository storyRepository;
    private final SprintRepository sprintRepository;
    private final MemberRepository memberRepository;
    private final AuditService auditService;
    private final TeamAccessService teamAccessService;

    /**
     * Deferred, because the alert path leads back here.
     *
     * StoryService -> CommitmentAlertService -> CommitmentHealthService -> StoryService is
     * a genuine cycle: commitment health is derived from the story summary. An
     * ObjectProvider resolves it at call time instead of construction time, which breaks
     * the cycle without pretending the dependency is not real.
     */
    private final ObjectProvider<CommitmentAlertService> commitmentAlertService;

    public StoryService(StoryRepository storyRepository,
                        SprintRepository sprintRepository,
                        MemberRepository memberRepository,
                        AuditService auditService,
                        TeamAccessService teamAccessService,
                        ObjectProvider<CommitmentAlertService> commitmentAlertService) {
        this.auditService = auditService;
        this.commitmentAlertService = commitmentAlertService;
        this.storyRepository = storyRepository;
        this.sprintRepository = sprintRepository;
        this.memberRepository = memberRepository;
        this.teamAccessService = teamAccessService;
    }

    private CommitmentAlertService alerts() {
        return commitmentAlertService.getObject();
    }

    @Transactional(readOnly = true)
    public List<Story> listStories(Long sprintId) {
        requireSprint(sprintId);
        return storyRepository.findBySprintIdOrderByIdAsc(sprintId).stream()
                .map(StoryService::toModel)
                .toList();
    }

    @Transactional
    public Story addStory(Long sprintId, StoryRequest request) {
        SprintEntity sprint = requireSprint(sprintId);
        // Measured before the write so the alert can fire on the transition rather than on
        // every story added to an already-overcommitted sprint.
        CommitmentLevel levelBefore = alerts().currentLevel(sprintId);

        StoryEntity entity = new StoryEntity();
        entity.setSprint(sprint);
        apply(entity, request, sprint);

        StoryEntity saved = storyRepository.save(entity);
        log.info("Story {} added to sprint {}", saved.getId(), sprintId);
        auditService.record("STORY_CREATED", "Story", saved.getId(),
                "sprint=" + sprintId + " title=" + saved.getTitle() + " points=" + saved.getStoryPoints());
        alerts().announceIfNewlyOvercommitted(sprintId, levelBefore);
        return toModel(saved);
    }

    @Transactional
    public Story updateStory(Long storyId, StoryRequest request) {
        StoryEntity entity = requireStory(storyId);
        ConcurrencyGuard.requireCurrentVersion(request.version(), entity.getVersion(), "story");
        apply(entity, request, entity.getSprint());
        StoryEntity saved = storyRepository.save(entity);
        auditService.record("STORY_UPDATED", "Story", saved.getId(),
                "title=" + saved.getTitle() + " status=" + saved.getStatus() + " points=" + saved.getStoryPoints());
        return toModel(saved);
    }

    @Transactional
    public void deleteStory(Long storyId) {
        StoryEntity story = storyRepository.findById(storyId)
                .orElseThrow(() -> NotFound.of("Story", storyId));
        requireSprint(story.getSprint().getId());
        String title = story.getTitle();
        storyRepository.delete(story);
        log.info("Story {} deleted", storyId);
        auditService.record("STORY_DELETED", "Story", storyId, "title=" + title);
    }

    /**
     * Sprint totals, computed from the stories on every read.
     */
    @Transactional(readOnly = true)
    public StorySummary summarise(Long sprintId) {
        requireSprint(sprintId);
        List<StoryEntity> stories = storyRepository.findBySprintIdOrderByIdAsc(sprintId);

        double committed = stories.stream().mapToDouble(StoryEntity::getStoryPoints).sum();
        double delivered = stories.stream()
                .filter(story -> story.getStatus() == StoryStatus.DONE)
                .mapToDouble(StoryEntity::getStoryPoints)
                .sum();
        int doneCount = (int) stories.stream()
                .filter(story -> story.getStatus() == StoryStatus.DONE)
                .count();
        double averageComplexity = stories.isEmpty() ? 0.0
                : stories.stream().mapToInt(StoryEntity::getComplexity).average().orElse(0.0);
        double progress = committed > 0 ? (delivered / committed) * 100.0 : 0.0;

        return new StorySummary(
                sprintId,
                stories.size(),
                doneCount,
                Rounding.to2dp(committed),
                Rounding.to2dp(delivered),
                Rounding.to2dp(averageComplexity),
                Rounding.to2dp(progress)
        );
    }

    private void apply(StoryEntity entity, StoryRequest request, SprintEntity sprint) {
        entity.setTitle(request.title().trim());
        entity.setType(request.type());
        entity.setStoryPoints(request.storyPoints());
        entity.setComplexity(request.complexity());
        entity.setStatus(request.status());
        entity.setAcceptance(request.acceptance() == null ? "" : request.acceptance().trim());
        entity.setMember(resolveAssignee(request.memberId(), sprint));
    }

    /**
     * An assignee must belong to the sprint's own team — assigning work to someone from
     * another team would silently corrupt that team's capacity picture.
     */
    private MemberEntity resolveAssignee(Long memberId, SprintEntity sprint) {
        if (memberId == null) {
            return null;
        }
        MemberEntity member = memberRepository.findById(memberId)
                .orElseThrow(() -> NotFound.member(memberId));

        if (!member.getTeam().getId().equals(sprint.getTeam().getId())) {
            throw new ResponseStatusException(BAD_REQUEST,
                    "Member " + memberId + " does not belong to the team that owns this sprint.");
        }
        return member;
    }

    private SprintEntity requireSprint(Long sprintId) {
        SprintEntity sprint = sprintRepository.findById(sprintId)
                .orElseThrow(() -> NotFound.sprint(sprintId));
        teamAccessService.requireAccess(sprint.getTeam().getId());
        return sprint;
    }

    private StoryEntity requireStory(Long storyId) {
        StoryEntity story = storyRepository.findById(storyId)
                .orElseThrow(() -> NotFound.of("Story", storyId));
        requireSprint(story.getSprint().getId());
        return story;
    }

    private static Story toModel(StoryEntity entity) {
        return new Story(
                entity.getId(),
                entity.getSprint().getId(),
                entity.getMember() == null ? null : entity.getMember().getId(),
                entity.getTitle(),
                entity.getType(),
                entity.getStoryPoints(),
                entity.getComplexity(),
                entity.getStatus(),
                entity.getAcceptance(),
                entity.getVersion()
        );
    }
}
