package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.persistence.entity.MemberEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MemberRepository extends JpaRepository<MemberEntity, Long> {
    List<MemberEntity> findByTeamIdOrderByIdAsc(Long teamId);
}

