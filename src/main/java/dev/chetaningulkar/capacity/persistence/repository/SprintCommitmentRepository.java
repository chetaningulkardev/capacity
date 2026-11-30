package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.persistence.entity.SprintCommitmentEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SprintCommitmentRepository extends JpaRepository<SprintCommitmentEntity, Long> {

    List<SprintCommitmentEntity> findBySprintIdOrderByPositionAscIdAsc(Long sprintId);

    void deleteBySprintId(Long sprintId);
}
