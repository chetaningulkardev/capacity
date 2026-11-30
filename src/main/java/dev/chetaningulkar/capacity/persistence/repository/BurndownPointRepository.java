package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.persistence.entity.BurndownPointEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface BurndownPointRepository extends JpaRepository<BurndownPointEntity, Long> {

    List<BurndownPointEntity> findBySprintIdOrderByPointDateAsc(Long sprintId);

    Optional<BurndownPointEntity> findBySprintIdAndPointDate(Long sprintId, LocalDate pointDate);

    void deleteBySprintId(Long sprintId);
}
