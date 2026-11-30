package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.persistence.entity.ReservedHoursEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ReservedHoursRepository extends JpaRepository<ReservedHoursEntity, Long> {

    List<ReservedHoursEntity> findBySprintIdOrderByIdAsc(Long sprintId);

    Optional<ReservedHoursEntity> findBySprintIdAndMemberId(Long sprintId, Long memberId);

    void deleteBySprintId(Long sprintId);

    void deleteByMemberId(Long memberId);
}
