package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.persistence.entity.RiskEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RiskRepository extends JpaRepository<RiskEntity, Long> {
    List<RiskEntity> findBySprintIdOrderByIdAsc(Long sprintId);

    void deleteBySprintId(Long sprintId);
}

