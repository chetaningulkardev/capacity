package dev.chetaningulkar.capacity;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.ObjectMapper;

import javax.sql.DataSource;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Guards story 3.1: the schema is owned by Flyway, not by Hibernate.
 *
 * The context only starts because {@code ddl-auto=validate} succeeded against the
 * migrated schema, so booting this test at all already proves the migrations and the
 * entity mappings agree. The assertions below cover the parts validation ignores —
 * migration history and the constraints added in V2.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Schema migrations")
class SchemaMigrationTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final String plannerAuth = basic("admin:admin123");

    @Autowired
    private Flyway flyway;

    @Autowired
    private DataSource dataSource;

    @LocalServerPort
    private int port;

    @Nested
    @DisplayName("Migration history")
    class History {

        @Test
        @DisplayName("every bundled migration is applied, none pending or failed")
        void allMigrationsApplied() {
            MigrationInfo[] applied = flyway.info().applied();
            assertThat(applied).isNotEmpty();
            assertThat(flyway.info().pending()).isEmpty();
            assertThat(Arrays.stream(applied).map(info -> info.getVersion().getVersion()))
                    .contains("1", "2", "3");
        }

        @Test
        @DisplayName("checksums still match — no migration was edited after release")
        void checksumsValidate() {
            // Throws if a previously applied migration file has been modified.
            flyway.validate();
        }
    }

    @Nested
    @DisplayName("Baseline schema")
    class Baseline {

        @Test
        @DisplayName("creates every table the application maps")
        void createsAllTables() throws Exception {
            List<String> expected = List.of(
                    "TEAMS", "MEMBERS", "SPRINTS", "CEREMONIES",
                    "MEMBER_ACTIVITIES", "RISKS", "RETRO_ACTIONS", "PUBLIC_HOLIDAYS", "STORIES");

            try (Connection connection = dataSource.getConnection();
                 ResultSet tables = connection.getMetaData()
                         .getTables(null, "PUBLIC", "%", new String[]{"TABLE"})) {

                List<String> actual = new java.util.ArrayList<>();
                while (tables.next()) {
                    actual.add(tables.getString("TABLE_NAME").toUpperCase());
                }
                assertThat(actual).containsAll(expected);
            }
        }
    }

    @Nested
    @DisplayName("V2 constraints")
    class Constraints {

        @Test
        @DisplayName("rejects a team name that already exists, with 409 rather than 500")
        void rejectsDuplicateTeamName() throws Exception {
            String name = "Duplicate Team " + System.nanoTime();

            post("/api/teams", """
                    {"name":"%s"}
                    """.formatted(name), 201);

            String problem = post("/api/teams", """
                    {"name":"%s"}
                    """.formatted(name), 409);

            assertThat(objectMapper.readTree(problem).get("status").asInt()).isEqualTo(409);
        }

        @Test
        @DisplayName("duplicate detection ignores case")
        void rejectsCaseOnlyDuplicate() throws Exception {
            String name = "Casing Team " + System.nanoTime();

            post("/api/teams", """
                    {"name":"%s"}
                    """.formatted(name), 201);

            post("/api/teams", """
                    {"name":"%s"}
                    """.formatted(name.toUpperCase()), 409);
        }

        @Test
        @DisplayName("the database refuses an allocation outside 0..1 even via raw SQL")
        void checkConstraintBlocksInvalidAllocation() throws Exception {
            long teamId = idOf(post("/api/teams", """
                    {"name":"Check Constraint Team %s"}
                    """.formatted(System.nanoTime()), 201));

            try (Connection connection = dataSource.getConnection();
                 Statement statement = connection.createStatement()) {

                assertThat(catchSqlFailure(statement,
                        "INSERT INTO members (team_id, name, allocation_percent) VALUES (%d, 'Over', 1.5)"
                                .formatted(teamId)))
                        .as("allocation_percent > 1 must be rejected by ck_member_allocation")
                        .isTrue();
            }
        }

        @Test
        @DisplayName("the database refuses a sprint that ends before it starts")
        void checkConstraintBlocksInvertedSprintDates() throws Exception {
            long teamId = idOf(post("/api/teams", """
                    {"name":"Inverted Dates Team %s"}
                    """.formatted(System.nanoTime()), 201));

            try (Connection connection = dataSource.getConnection();
                 Statement statement = connection.createStatement()) {

                assertThat(catchSqlFailure(statement, """
                        INSERT INTO sprints (team_id, name, start_date, end_date, working_days, hours_per_day, focus_factor)
                        VALUES (%d, 'Backwards', DATE '2026-04-14', DATE '2026-04-01', 10, 8, 0.85)
                        """.formatted(teamId)))
                        .as("end_date < start_date must be rejected by ck_sprint_dates")
                        .isTrue();
            }
        }

        private boolean catchSqlFailure(Statement statement, String sql) {
            try {
                statement.executeUpdate(sql);
                return false;
            } catch (Exception expected) {
                return true;
            }
        }
    }

    // ---------- helpers ----------

    private String post(String path, String json, int expectedStatus) throws Exception {
        HttpResponse<String> response = httpClient.send(
                HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                        .header("Content-Type", "application/json")
                        .header("Authorization", plannerAuth)
                        .POST(HttpRequest.BodyPublishers.ofString(json))
                        .build(),
                HttpResponse.BodyHandlers.ofString());

        assertThat(response.statusCode())
                .as("POST %s -> %s", path, response.body())
                .isEqualTo(expectedStatus);
        return response.body();
    }

    private long idOf(String json) {
        return objectMapper.readTree(json).get("id").asLong();
    }

    private static String basic(String credentials) {
        return "Basic " + Base64.getEncoder()
                .encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }
}

