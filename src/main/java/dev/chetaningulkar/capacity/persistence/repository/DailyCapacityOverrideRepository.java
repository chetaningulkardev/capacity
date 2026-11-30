package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.persistence.entity.DailyCapacityOverrideEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface DailyCapacityOverrideRepository extends JpaRepository<DailyCapacityOverrideEntity, Long> {

    List<DailyCapacityOverrideEntity> findBySprintIdOrderByOverrideDateAsc(Long sprintId);

    Optional<DailyCapacityOverrideEntity> findBySprintIdAndMemberIdAndOverrideDate(
            Long sprintId, Long memberId, LocalDate overrideDate);

    void deleteBySprintId(Long sprintId);

    void deleteByMemberId(Long memberId);
}
