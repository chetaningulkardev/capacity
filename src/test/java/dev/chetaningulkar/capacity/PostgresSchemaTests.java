package dev.chetaningulkar.capacity;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Story 3.6 — the migrations run on the engine production uses.
 *
 * Every other test builds the schema with H2. H2 accepts a good deal that PostgreSQL does
 * not: identifier casing, reserved words used as column names, type coercions, and its own
 * dialect of `MERGE`. A migration that is subtly H2-only passes the entire suite and then
 * fails on the first real deployment, at the worst possible moment — halfway through
 * Flyway, with the schema partly applied.
 *
 * The point is not to re-test the application logic; the H2 suite covers that thoroughly
 * and quickly. It is to prove the **schema itself** is portable, so the test asserts that
 * every migration applied cleanly and that the tables and constraints Hibernate expects
 * actually exist. `ddl-auto=validate` does the rest: if a column type or nullability
 * differs from the entity mapping, the context does not start.
 *
 * Skipped automatically when Docker is unavailable, so a contributor without it is not
 * blocked. CI runs it on every push, where Docker is always present.
 */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest
@DisplayName("PostgreSQL schema")
class PostgresSchemaTests {

    @Container
    @SuppressWarnings("resource")
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private DataSource dataSource;

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        // The demo dataset is a fixture for the UI, not part of the schema under test.
        registry.add("app.demo-data.enabled", () -> "false");
    }

    @Test
    @DisplayName("is really PostgreSQL, not H2 falling back")
    void isReallyPostgres() throws SQLException {
        // Without this, a misconfigured datasource would quietly leave the whole class
        // testing H2 again and passing for the wrong reason.
        try (Connection connection = dataSource.getConnection()) {
            assertThat(connection.getMetaData().getDatabaseProductName()).isEqualTo("PostgreSQL");
        }
    }

    @Test
    @DisplayName("every migration applies cleanly and in order")
    void everyMigrationApplies() throws SQLException {
        List<String> versions = new ArrayList<>();
        try (Connection connection = dataSource.getConnection();
             ResultSet rows = connection.createStatement().executeQuery(
                     "SELECT version, success FROM flyway_schema_history ORDER BY installed_rank")) {
            while (rows.next()) {
                assertThat(rows.getBoolean("success"))
                        .as("migration V%s applied", rows.getString("version"))
                        .isTrue();
                versions.add(rows.getString("version"));
            }
        }

        // Named explicitly: a migration silently skipped leaves a schema the entity
        // mappings still validate against today and will not tomorrow.
        assertThat(versions).containsExactly("1", "2", "3", "4", "5", "6", "7", "8", "9");
    }

    @Test
    @DisplayName("creates every table the application maps")
    void createsEveryTable() throws SQLException {
        assertThat(tableNames()).contains(
                "teams", "members", "sprints", "member_activities", "ceremonies",
                "public_holidays", "stories", "risks", "retro_actions", "team_settings",
                "reserved_hours", "daily_capacity_overrides", "burndown_points",
                "sprint_commitments", "users", "user_teams", "audit_events");
    }

    @Test
    @DisplayName("keeps the CHECK constraints that guard the capacity formula")
    void keepsTheCheckConstraints() throws SQLException {
        List<String> constraints = new ArrayList<>();
        try (Connection connection = dataSource.getConnection();
             ResultSet rows = connection.createStatement().executeQuery(
                     "SELECT conname FROM pg_constraint WHERE contype = 'c'")) {
            while (rows.next()) {
                constraints.add(rows.getString(1));
            }
        }

        // A focus factor above 1 or a negative allocation makes the formula produce
        // nonsense. H2 accepts the constraint syntax; this proves PostgreSQL kept it.
        assertThat(constraints).anyMatch(name -> name.contains("focus"));
        assertThat(constraints).anyMatch(name -> name.contains("allocation"));
    }

    private List<String> tableNames() throws SQLException {
        List<String> names = new ArrayList<>();
        try (Connection connection = dataSource.getConnection()) {
            DatabaseMetaData metaData = connection.getMetaData();
            try (ResultSet rows = metaData.getTables(null, "public", "%", new String[]{"TABLE"})) {
                while (rows.next()) {
                    names.add(rows.getString("TABLE_NAME").toLowerCase());
                }
            }
        }
        return names;
    }
}
