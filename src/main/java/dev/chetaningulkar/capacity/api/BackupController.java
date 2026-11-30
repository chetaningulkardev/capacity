package dev.chetaningulkar.capacity.api;

import dev.chetaningulkar.capacity.api.dto.BackupSnapshot;
import dev.chetaningulkar.capacity.service.BackupService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Legacy backup endpoints. SecurityConfig intentionally denies access while the
 * installation-wide restore behavior remains unsuitable for a multi-workspace app.
 */
@RestController
@RequestMapping("/api/backup")
public class BackupController {

    private final BackupService backupService;

    public BackupController(BackupService backupService) {
        this.backupService = backupService;
    }

    @GetMapping
    public BackupSnapshot export() {
        return backupService.export();
    }
}
