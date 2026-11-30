package dev.chetaningulkar.capacity.persistence.repository;

import dev.chetaningulkar.capacity.persistence.entity.AuditEventEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

/**
 * Reads and inserts only.
 *
 * {@code JpaRepository} does expose {@code delete}, but nothing in the application calls
 * it and no endpoint routes to it, which is what keeps the trail append-only in practice.
 */
public interface AuditEventRepository extends JpaRepository<AuditEventEntity, Long> {

    Page<AuditEventEntity> findAllByOrderByOccurredAtDescIdDesc(Pageable pageable);

    Page<AuditEventEntity> findByWorkspace_IdOrderByOccurredAtDescIdDesc(Long workspaceId, Pageable pageable);

    Page<AuditEventEntity> findByWorkspace_IdAndUsernameIgnoreCaseOrderByOccurredAtDescIdDesc(
            Long workspaceId, String username, Pageable pageable);

    Page<AuditEventEntity> findByWorkspace_IdAndEntityTypeIgnoreCaseOrderByOccurredAtDescIdDesc(
            Long workspaceId, String entityType, Pageable pageable);

    Page<AuditEventEntity> findByUsernameIgnoreCaseOrderByOccurredAtDescIdDesc(String username, Pageable pageable);

    Page<AuditEventEntity> findByEntityTypeIgnoreCaseOrderByOccurredAtDescIdDesc(String entityType, Pageable pageable);
}
