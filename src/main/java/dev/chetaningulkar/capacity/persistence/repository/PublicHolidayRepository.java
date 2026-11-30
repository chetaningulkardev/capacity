package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.persistence.entity.PublicHolidayEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface PublicHolidayRepository extends JpaRepository<PublicHolidayEntity, Long> {

    List<PublicHolidayEntity> findByTeamIdOrderByDateAsc(Long teamId);

    /** Holidays that fall inside a sprint window — used by the capacity calculation. */
    List<PublicHolidayEntity> findByTeamIdAndDateBetween(Long teamId, LocalDate start, LocalDate end);

    boolean existsByTeamIdAndDate(Long teamId, LocalDate date);

    void deleteByTeamId(Long teamId);
}

