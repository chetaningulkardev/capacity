package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.persistence.entity.SprintEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SprintRepository extends JpaRepository<SprintEntity, Long> {
    List<SprintEntity> findByTeamIdOrderByIdAsc(Long teamId);
}

