package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.model.ActivityType;
import dev.chetaningulkar.capacity.persistence.entity.MemberActivityEntity;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface MemberActivityRepository extends JpaRepository<MemberActivityEntity, Long> {
    List<MemberActivityEntity> findBySprintId(Long sprintId);
    List<MemberActivityEntity> findByMemberId(Long memberId);

    /**
     * The leave report reads the member and team names off every row, so they are fetched
     * with the query instead of through a lazy proxy per row.
     */
    @EntityGraph(attributePaths = {"member", "sprint", "sprint.team"})
    List<MemberActivityEntity> findByTypeAndActivityDate(ActivityType type, LocalDate activityDate);

    boolean existsBySprintTeamIdAndActivityDate(Long teamId, LocalDate activityDate);

    /** Everything a member has logged on one day, whichever sprint booked it. */
    List<MemberActivityEntity> findByMemberIdAndActivityDate(Long memberId, LocalDate activityDate);
}
