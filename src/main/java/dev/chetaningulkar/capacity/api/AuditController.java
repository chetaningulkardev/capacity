package dev.chetaningulkar.capacity.api;

import dev.chetaningulkar.capacity.model.AuditEvent;
import dev.chetaningulkar.capacity.service.AuditService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Reads the audit trail.
 *
 * There is deliberately no write, update or delete route: the trail is written as a side
 * effect of the actions it records, and nobody — including a planner — can edit it.
 */
@RestController
@RequestMapping("/api/audit-events")
public class AuditController {

    private static final int MAX_PAGE_SIZE = 200;

    private final AuditService auditService;

    public AuditController(AuditService auditService) {
        this.auditService = auditService;
    }

    @GetMapping
    public Page<AuditEvent> list(@RequestParam(required = false) String username,
                                 @RequestParam(required = false) String entityType,
                                 @RequestParam(defaultValue = "0") int page,
                                 @RequestParam(defaultValue = "50") int size) {
        // Capped so a client cannot ask for the entire trail in one response and turn a
        // read into an outage.
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        int safePage = Math.max(page, 0);
        return auditService.list(username, entityType, PageRequest.of(safePage, safeSize));
    }
}
