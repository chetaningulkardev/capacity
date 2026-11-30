package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.persistence.entity.CeremonyEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CeremonyRepository extends JpaRepository<CeremonyEntity, Long> {
    List<CeremonyEntity> findBySprintId(Long sprintId);
}

