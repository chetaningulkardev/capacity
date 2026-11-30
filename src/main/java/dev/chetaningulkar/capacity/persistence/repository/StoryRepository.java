package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.persistence.entity.StoryEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface StoryRepository extends JpaRepository<StoryEntity, Long> {

    List<StoryEntity> findBySprintIdOrderByIdAsc(Long sprintId);

    void deleteBySprintId(Long sprintId);

    /**
     * Deleting a member must not delete their work. Unassigning keeps the sprint's
     * committed points intact, which is what a planner expects when someone leaves
     * the team mid-sprint.
     *
     * <p>{@code flushAutomatically} matters here: this bulk update only touches the
     * {@code stories} table, so Hibernate would not otherwise flush the pending deletes
     * queued earlier in the same transaction. {@code clearAutomatically} is deliberately
     * <em>not</em> set — clearing the persistence context would discard those pending
     * deletes entirely and leave the member delete failing on a foreign key.</p>
     */
    @Modifying(flushAutomatically = true)
    @Query("update StoryEntity s set s.member = null where s.member.id = :memberId")
    void unassignMember(@Param("memberId") Long memberId);
}

