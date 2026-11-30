package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.persistence.entity.RetroActionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RetroActionRepository extends JpaRepository<RetroActionEntity, Long> {
    List<RetroActionEntity> findBySprintIdOrderByIdAsc(Long sprintId);

    void deleteBySprintId(Long sprintId);
}

