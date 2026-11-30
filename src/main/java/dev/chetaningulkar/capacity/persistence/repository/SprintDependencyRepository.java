package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.model.DependencyStatus;
import dev.chetaningulkar.capacity.persistence.entity.SprintDependencyEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface SprintDependencyRepository extends JpaRepository<SprintDependencyEntity, Long> {

    /**
     * Everything touching a team, in either direction.
     *
     * A team's board is only useful if it shows both what they are waiting on and what
     * they are holding up — the second half is the part that prompts action.
     */
    @Query("""
            SELECT d FROM SprintDependencyEntity d
            WHERE d.blockedTeam.id = :teamId OR d.blockingTeam.id = :teamId
            ORDER BY d.status ASC, d.neededBy ASC NULLS LAST, d.id ASC
            """)
    List<SprintDependencyEntity> findForTeam(long teamId);

    List<SprintDependencyEntity> findByStatusOrderByNeededByAscIdAsc(DependencyStatus status);
}
