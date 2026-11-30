package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.AuditEvent;
import dev.chetaningulkar.capacity.persistence.entity.AuditEventEntity;
import dev.chetaningulkar.capacity.persistence.repository.AuditEventRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/**
 * The server-side audit trail.
 *
 * It replaces a browser {@code localStorage} log that could only see what this browser
 * did, was capped at 200 rows, and offered the audited person a "Clear All" button.
 *
 * Recording runs in its own transaction ({@link Propagation#REQUIRES_NEW}) so that an
 * action which is later rolled back still leaves evidence that it was attempted, and so a
 * failure to write the trail can never roll back the business change itself.
 */
@Service
public class AuditService {

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);
    private static final int MAX_DETAILS = 1000;
    private static final String SYSTEM_USER = "system";

    private final AuditEventRepository repository;

    /**
     * Deferred, because WorkspaceService records its own creations through this service.
     *
     * AuditService -> WorkspaceService -> AuditService is a real cycle rather than an
     * accident of wiring, so it is resolved at call time instead of being hidden.
     */
    private final ObjectProvider<WorkspaceService> workspaceService;

    public AuditService(AuditEventRepository repository, ObjectProvider<WorkspaceService> workspaceService) {
        this.workspaceService = workspaceService;
        this.repository = repository;
    }

    /** Records an action attributed to whoever is currently authenticated. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(String action, String entityType, Long entityId, String details) {
        recordAs(currentUsername(), action, entityType, entityId, details);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordAs(String username, String action, String entityType, Long entityId, String details) {
        try {
            AuditEventEntity entity = new AuditEventEntity();
            // The trail is per-tenant: one workspace reading another's activity would
            // disclose team names, usernames and what they are working on.
            entity.setWorkspace(workspaceService.getObject().currentWorkspace());
            entity.setOccurredAt(Instant.now());
            entity.setUsername(truncate(username == null ? SYSTEM_USER : username, 64));
            entity.setAction(truncate(action, 64));
            entity.setEntityType(truncate(entityType, 64));
            entity.setEntityId(entityId);
            entity.setDetails(truncate(details, MAX_DETAILS));
            repository.save(entity);
        } catch (RuntimeException ex) {
            // An unwritable trail must not take the user's action down with it; the
            // application log keeps the evidence either way.
            log.error("Failed to record audit event {} on {} {}", action, entityType, entityId, ex);
        }
    }

    @Transactional(readOnly = true)
    public Page<AuditEvent> list(String username, String entityType, Pageable pageable) {
        Long workspaceId = workspaceService.getObject().current().id();
        Page<AuditEventEntity> page;
        if (username != null && !username.isBlank()) {
            page = workspaceId == null
                    ? repository.findByUsernameIgnoreCaseOrderByOccurredAtDescIdDesc(username.trim(), pageable)
                    : repository.findByWorkspace_IdAndUsernameIgnoreCaseOrderByOccurredAtDescIdDesc(
                            workspaceId, username.trim(), pageable);
        } else if (entityType != null && !entityType.isBlank()) {
            page = workspaceId == null
                    ? repository.findByEntityTypeIgnoreCaseOrderByOccurredAtDescIdDesc(entityType.trim(), pageable)
                    : repository.findByWorkspace_IdAndEntityTypeIgnoreCaseOrderByOccurredAtDescIdDesc(
                            workspaceId, entityType.trim(), pageable);
        } else {
            page = workspaceId == null
                    ? repository.findAllByOrderByOccurredAtDescIdDesc(pageable)
                    : repository.findByWorkspace_IdOrderByOccurredAtDescIdDesc(workspaceId, pageable);
        }
        return page.map(AuditService::toModel);
    }

    public static String currentUsername() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            return SYSTEM_USER;
        }
        return authentication.getName();
    }

    private static String truncate(String value, int max) {
        if (value == null) {
            return null;
        }
        return value.length() <= max ? value : value.substring(0, max);
    }

    private static AuditEvent toModel(AuditEventEntity entity) {
        return new AuditEvent(
                entity.getId(),
                entity.getOccurredAt(),
                entity.getUsername(),
                entity.getAction(),
                entity.getEntityType(),
                entity.getEntityId(),
                entity.getDetails()
        );
    }
}
