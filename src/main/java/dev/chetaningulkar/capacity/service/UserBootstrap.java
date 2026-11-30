package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.config.AppProperties;
import dev.chetaningulkar.capacity.model.UserRole;
import dev.chetaningulkar.capacity.persistence.entity.UserEntity;
import dev.chetaningulkar.capacity.persistence.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Seeds the first accounts so a fresh database is reachable.
 *
 * It only ever runs against an empty {@code users} table: once a real administrator
 * exists, configuration must not be able to silently reinstate or overwrite an account.
 */
@Component
public class UserBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(UserBootstrap.class);

    private final UserRepository repository;
    private final WorkspaceService workspaceService;
    private final PasswordEncoder passwordEncoder;
    private final AppProperties appProperties;

    public UserBootstrap(UserRepository repository, PasswordEncoder passwordEncoder, AppProperties appProperties, WorkspaceService workspaceService) {
        this.workspaceService = workspaceService;
        this.repository = repository;
        this.passwordEncoder = passwordEncoder;
        this.appProperties = appProperties;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (repository.count() > 0) {
            return;
        }
        seed(appProperties.getSecurity().getAdmin(), UserRole.PLANNER);
        seed(appProperties.getSecurity().getViewer(), UserRole.VIEWER);
        if (repository.count() == 0) {
            log.warn("No users were seeded: set APP_ADMIN_USERNAME and APP_ADMIN_PASSWORD to create the first account.");
        }
    }

    private void seed(AppProperties.Account account, UserRole role) {
        String username = account.getUsername();
        String password = account.getPassword();
        if (username == null || username.isBlank() || password == null || password.isBlank()) {
            return;
        }
        UserEntity entity = new UserEntity();
        // Bootstrap runs before anybody has signed in, so this is always the default
        // workspace — the one V11 created for everything that predates tenancy.
        entity.setWorkspace(workspaceService.currentWorkspace());
        entity.setUsername(username.trim());
        entity.setPasswordHash(passwordEncoder.encode(password));
        entity.setRole(role);
        entity.setEnabled(true);
        repository.save(entity);
        log.info("Seeded initial {} account '{}'", role, entity.getUsername());
    }
}
