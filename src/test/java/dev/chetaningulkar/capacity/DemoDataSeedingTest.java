package dev.chetaningulkar.capacity;

import dev.chetaningulkar.capacity.persistence.entity.TeamEntity;
import dev.chetaningulkar.capacity.persistence.repository.BurndownPointRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintCommitmentRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintDependencyRepository;
import dev.chetaningulkar.capacity.persistence.repository.SprintRepository;
import dev.chetaningulkar.capacity.persistence.repository.TeamRepository;
import dev.chetaningulkar.capacity.persistence.repository.UserRepository;
import dev.chetaningulkar.capacity.demo.DemoDataSeeder;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The demo dataset seeds against a real database.
 *
 * `DemoDataSeederTest` covers what the seeder *writes*, but it stubs every repository, so
 * a column constraint cannot fail there. When workspaces arrived (story 7.10) the seeder
 * kept creating teams through the repository without one, and the NOT NULL constraint
 * killed the application on startup — with the whole unit suite green, because no test ran
 * the seeder against a schema.
 *
 * This boots the application with seeding switched on. It asserts almost nothing about the
 * content, which is `DemoDataSeederTest`'s job; the point is that the transaction commits.
 */
@SpringBootTest
// The seeder is @Profile("dev"), which is exactly why nothing caught the workspace
// regression: the whole suite runs without that profile, so the seeder never executed
// against a schema anywhere.
@ActiveProfiles("dev")
@TestPropertySource(properties = {
        "app.demo-data.enabled=true",
        // Its own database: the seeder skips itself when its teams already exist, so
        // sharing one with the rest of the suite would make this pass without running.
        "spring.datasource.url=jdbc:h2:mem:demo-seed;DB_CLOSE_DELAY=-1"
})
@DisplayName("Demo data seeding")
class DemoDataSeedingTest {

    @Autowired
    private TeamRepository teamRepository;

    @Autowired
    private UserRepository userRepository;
    @Autowired
    private SprintRepository sprintRepository;
    @Autowired
    private BurndownPointRepository burndownPointRepository;
    @Autowired
    private SprintCommitmentRepository sprintCommitmentRepository;
    @Autowired
    private SprintDependencyRepository sprintDependencyRepository;
    @Autowired
    private DemoDataSeeder demoDataSeeder;

    @Test
    @DisplayName("commits against a real schema")
    void commitsAgainstARealSchema() {
        // Reaching this point at all means the context started, which is the assertion:
        // a seeder that violates a constraint takes the whole application down with it.
        assertThat(teamRepository.count()).isPositive();
    }

    @Test
    @DisplayName("gives every seeded team a workspace")
    void everySeededTeamHasAWorkspace() {
        for (TeamEntity team : teamRepository.findAll()) {
            assertThat(team.getWorkspace())
                    .as("team '%s' must belong to a workspace", team.getName())
                    .isNotNull();
        }
    }

    @Test
    @DisplayName("gives every bootstrapped account a workspace")
    void everyBootstrappedAccountHasAWorkspace() {
        assertThat(userRepository.findAll())
                .isNotEmpty()
                .allSatisfy(user -> assertThat(user.getWorkspace()).isNotNull());
    }

    @Test
    @DisplayName("populates showcase reports and cross-team coordination")
    void populatesShowcaseFeatures() {
        TeamEntity productDelivery = teamRepository.findByNameIgnoreCase("Customer Experience").orElseThrow();
        var sprints = sprintRepository.findByTeamIdOrderByIdAsc(productDelivery.getId());
        var completedSprint = sprints.stream()
                .filter(sprint -> sprint.getName().equals("Sprint 24 — Workspace Governance"))
                .findFirst().orElseThrow();
        var activeSprint = sprints.stream()
                .filter(sprint -> sprint.getName().equals("Sprint 25 — Release Readiness"))
                .findFirst().orElseThrow();

        assertThat(burndownPointRepository.findBySprintIdOrderByPointDateAsc(completedSprint.getId()))
                .hasSize(10);
        assertThat(sprintCommitmentRepository.findBySprintIdOrderByPositionAscIdAsc(activeSprint.getId()))
                .singleElement()
                .satisfies(commitment -> assertThat(commitment.getCommittedPoints()).isPositive());
        assertThat(sprintDependencyRepository.findForTeam(productDelivery.getId()))
                .singleElement()
                .satisfies(dependency -> assertThat(dependency.getDescription()).contains("health endpoint"));

        long teamsBeforeRestart = teamRepository.count();
        long burndownBeforeRestart = burndownPointRepository.count();
        demoDataSeeder.run(null);

        assertThat(teamRepository.count()).isEqualTo(teamsBeforeRestart);
        assertThat(burndownPointRepository.count()).isEqualTo(burndownBeforeRestart);
        assertThat(sprintCommitmentRepository.findBySprintIdOrderByPositionAscIdAsc(activeSprint.getId()))
                .hasSize(1);
        assertThat(sprintDependencyRepository.findForTeam(productDelivery.getId()))
                .hasSize(1);
    }
}
