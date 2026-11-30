package dev.chetaningulkar.capacity.persistence;

import dev.chetaningulkar.capacity.config.JpaAuditingConfig;
import dev.chetaningulkar.capacity.persistence.entity.TeamEntity;
import dev.chetaningulkar.capacity.persistence.entity.WorkspaceEntity;
import dev.chetaningulkar.capacity.persistence.repository.WorkspaceRepository;
import dev.chetaningulkar.capacity.persistence.repository.TeamRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The audit columns are filled by Spring Data's listener rather than by any service, so
 * nothing can forget to set them and nothing can set them to a value of its choosing.
 *
 * A persistence slice rather than a full application: this is a mapping and listener
 * question, and running it against the real migrations is what proves the columns exist.
 */
@DataJpaTest
@Import(JpaAuditingConfig.class)
@DisplayName("Audit columns")
class AuditColumnsTest {

    @Autowired
    private TeamRepository teamRepository;

    @Autowired
    private WorkspaceRepository workspaceRepository;

    @Autowired
    private EntityManager entityManager;

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("stamp the author and the time on insert")
    void stampsCreation() {
        authenticateAs("asha");

        TeamEntity saved = save("Platform " + System.nanoTime());

        assertThat(saved.getCreatedAt()).isNotNull().isBefore(Instant.now().plusSeconds(1));
        assertThat(saved.getCreatedBy()).isEqualTo("asha");
        assertThat(saved.getUpdatedBy()).isEqualTo("asha");
    }

    @Test
    @DisplayName("record the second author on update while keeping the first as creator")
    void keepsTheOriginalAuthor() {
        authenticateAs("asha");
        Long id = save("Platform " + System.nanoTime()).getId();

        authenticateAs("ben");
        TeamEntity reloaded = teamRepository.findById(id).orElseThrow();
        reloaded.setName("Renamed " + System.nanoTime());
        teamRepository.saveAndFlush(reloaded);
        entityManager.clear();

        TeamEntity after = teamRepository.findById(id).orElseThrow();
        assertThat(after.getCreatedBy()).isEqualTo("asha");
        assertThat(after.getUpdatedBy()).isEqualTo("ben");
    }

    @Test
    @DisplayName("attribute an unauthenticated write to the system rather than to nobody")
    void attributesBackgroundWork() {
        SecurityContextHolder.clearContext();

        assertThat(save("Seeded " + System.nanoTime()).getCreatedBy()).isEqualTo("system");
    }

    /** The workspace V11 creates for everything that predates tenancy. */
    private WorkspaceEntity defaultWorkspace() {
        return workspaceRepository.findBySlug("default").orElseThrow();
    }

    private TeamEntity save(String name) {
        TeamEntity team = new TeamEntity();
        team.setName(name);
        // Every team belongs to a workspace (story 7.10). A slice test builds entities by
        // hand, so it has to supply what the service layer would.
        team.setWorkspace(defaultWorkspace());
        TeamEntity saved = teamRepository.saveAndFlush(team);
        entityManager.clear();
        return teamRepository.findById(saved.getId()).orElseThrow();
    }

    private void authenticateAs(String username) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, "n/a", List.of()));
    }
}
