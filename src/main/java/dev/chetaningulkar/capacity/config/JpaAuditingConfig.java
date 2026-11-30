package dev.chetaningulkar.capacity.config;

import dev.chetaningulkar.capacity.service.AuditService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.AuditorAware;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;

import java.util.Optional;

/**
 * Tells Spring Data who is making each change.
 *
 * The auditor is resolved from the security context on every write rather than being
 * passed in by callers, so a service cannot record somebody else as the author — by
 * accident or otherwise.
 */
@Configuration
@EnableJpaAuditing(auditorAwareRef = "auditorProvider")
public class JpaAuditingConfig {

    @Bean
    public AuditorAware<String> auditorProvider() {
        // Never empty: a background job or a migration is still somebody, and "system" is
        // a more honest answer than a null author.
        return () -> Optional.of(AuditService.currentUsername());
    }
}
