package dev.chetaningulkar.capacity;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Covers public holidays and their effect on the capacity calculation, plus the
 * {@code /api/me} identity endpoint used by the frontend route guards.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DisplayName("Holidays & identity API")
class HolidayApiTests {

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final ObjectMapper objectMapper = new ObjectMapper();

    private final String plannerAuth = basic("admin:admin123");
    private final String viewerAuth = basic("viewer:viewer123");

    @LocalServerPort
    private int port;

    private long teamId;
    private long sprintId;

    @BeforeEach
    void setUp() throws Exception {
        teamId = idOf(post("/api/teams", """
                {"name":"Holiday Team %s"}
                """.formatted(System.nanoTime()), plannerAuth, 201));

        post("/api/teams/%d/members".formatted(teamId), """
                {"name":"Asha","allocationPercent":1.0}
                """, plannerAuth, 201);

        // Wed 2026-04-01 .. Tue 2026-04-14, 10 working days at 8h = 80 gross hours.
        sprintId = idOf(post("/api/teams/%d/sprints".formatted(teamId), """
                {
                  "name":"Sprint 1",
                  "startDate":"2026-04-01",
                  "endDate":"2026-04-14",
                  "workingDays":10,
                  "hoursPerDay":8,
                  "focusFactor":1.0
                }
                """, plannerAuth, 201));
    }

    @Test
    @DisplayName("creates and lists a holiday")
    void createsHoliday() throws Exception {
        String body = post("/api/teams/%d/holidays".formatted(teamId), """
                {"date":"2026-04-03","name":"Good Friday"}
                """, plannerAuth, 201);

        JsonNode holiday = objectMapper.readTree(body);
        assertThat(holiday.get("name").asText()).isEqualTo("Good Friday");
        assertThat(holiday.get("date").asText()).isEqualTo("2026-04-03");

        JsonNode list = objectMapper.readTree(get("/api/teams/%d/holidays".formatted(teamId), plannerAuth, 200));
        assertThat(list).hasSize(1);
    }

    @Test
    @DisplayName("rejects a duplicate holiday on the same date")
    void rejectsDuplicateHoliday() throws Exception {
        post("/api/teams/%d/holidays".formatted(teamId), """
                {"date":"2026-04-03","name":"Good Friday"}
                """, plannerAuth, 201);

        String body = post("/api/teams/%d/holidays".formatted(teamId), """
                {"date":"2026-04-03","name":"Duplicate"}
                """, plannerAuth, 409);

        assertThat(objectMapper.readTree(body).get("status").asInt()).isEqualTo(409);
    }

    @Test
    @DisplayName("requires both a date and a name")
    void validatesHolidayFields() throws Exception {
        String body = post("/api/teams/%d/holidays".formatted(teamId), """
                {"date":"2026-04-03","name":""}
                """, plannerAuth, 400);

        assertThat(objectMapper.readTree(body).get("errors").get("name").asText()).isNotBlank();
    }

    @Test
    @DisplayName("deducts a weekday holiday from sprint capacity")
    void weekdayHolidayReducesCapacity() throws Exception {
        double before = totalEffectiveHours();
        assertThat(before).isEqualTo(80.0);

        // 2026-04-03 is a Friday — a real working day.
        post("/api/teams/%d/holidays".formatted(teamId), """
                {"date":"2026-04-03","name":"Good Friday"}
                """, plannerAuth, 201);

        assertThat(totalEffectiveHours()).isEqualTo(72.0);
    }

    @Test
    @DisplayName("ignores a weekend holiday because it consumes no working day")
    void weekendHolidayDoesNotReduceCapacity() throws Exception {
        // 2026-04-04 is a Saturday.
        post("/api/teams/%d/holidays".formatted(teamId), """
                {"date":"2026-04-04","name":"Weekend Holiday"}
                """, plannerAuth, 201);

        assertThat(totalEffectiveHours()).isEqualTo(80.0);
    }

    @Test
    @DisplayName("ignores a holiday outside the sprint window")
    void holidayOutsideSprintIsIgnored() throws Exception {
        post("/api/teams/%d/holidays".formatted(teamId), """
                {"date":"2026-06-01","name":"Later Holiday"}
                """, plannerAuth, 201);

        assertThat(totalEffectiveHours()).isEqualTo(80.0);
    }

    @Test
    @DisplayName("restores capacity when the holiday is deleted")
    void deletingHolidayRestoresCapacity() throws Exception {
        long holidayId = idOf(post("/api/teams/%d/holidays".formatted(teamId), """
                {"date":"2026-04-03","name":"Good Friday"}
                """, plannerAuth, 201));

        assertThat(totalEffectiveHours()).isEqualTo(72.0);

        delete("/api/holidays/%d".formatted(holidayId), plannerAuth, 204);

        assertThat(totalEffectiveHours()).isEqualTo(80.0);
    }

    @Test
    @DisplayName("reports holiday hours in the capacity breakdown")
    void exposesHolidayHoursPerMember() throws Exception {
        post("/api/teams/%d/holidays".formatted(teamId), """
                {"date":"2026-04-03","name":"Good Friday"}
                """, plannerAuth, 201);

        JsonNode capacity = objectMapper.readTree(get("/api/sprints/%d/capacity".formatted(sprintId), plannerAuth, 200));
        JsonNode member = capacity.get("memberCapacities").get(0);

        assertThat(member.get("holidayHours").asDouble()).isEqualTo(8.0);
        assertThat(member.get("netHours").asDouble()).isEqualTo(72.0);
    }

    @Test
    @DisplayName("a VIEWER may read holidays but not create them")
    void enforcesRoleOnHolidays() throws Exception {
        get("/api/teams/%d/holidays".formatted(teamId), viewerAuth, 200);

        post("/api/teams/%d/holidays".formatted(teamId), """
                {"date":"2026-04-06","name":"Should be rejected"}
                """, viewerAuth, 403);
    }

    @Test
    @DisplayName("/api/me reports PLANNER with write permission")
    void reportsPlannerIdentity() throws Exception {
        JsonNode me = objectMapper.readTree(get("/api/me", plannerAuth, 200));

        assertThat(me.get("username").asText()).isEqualTo("admin");
        assertThat(me.get("canWrite").asBoolean()).isTrue();
        assertThat(me.get("roles").toString()).contains("PLANNER");
    }

    @Test
    @DisplayName("/api/me reports VIEWER without write permission")
    void reportsViewerIdentity() throws Exception {
        JsonNode me = objectMapper.readTree(get("/api/me", viewerAuth, 200));

        assertThat(me.get("username").asText()).isEqualTo("viewer");
        assertThat(me.get("canWrite").asBoolean()).isFalse();
        assertThat(me.get("roles").toString()).contains("VIEWER");
    }

    @Test
    @DisplayName("the CSV export includes the holiday column")
    void csvIncludesHolidayColumn() throws Exception {
        String csv = get("/api/reports/sprints/%d/capacity.csv".formatted(sprintId), plannerAuth, 200);

        assertThat(csv).contains("holidayHours");
        // RFC 4180 line endings keep Excel happy.
        assertThat(csv).contains("\r\n");
    }

    // ---------------- helpers ----------------

    private double totalEffectiveHours() throws Exception {
        JsonNode capacity = objectMapper.readTree(
                get("/api/sprints/%d/capacity".formatted(sprintId), plannerAuth, 200));
        return capacity.get("totalEffectiveHours").asDouble();
    }

    private static String basic(String credentials) {
        return "Basic " + Base64.getEncoder().encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
    }

    private long idOf(String json) {
        return objectMapper.readTree(json).get("id").asLong();
    }

    private String post(String path, String json, String auth, int expectedStatus)
            throws IOException, InterruptedException {
        return send(HttpRequest.newBuilder(uri(path))
                .header("Content-Type", "application/json")
                .header("Authorization", auth)
                .POST(HttpRequest.BodyPublishers.ofString(json)), expectedStatus);
    }

    private String get(String path, String auth, int expectedStatus)
            throws IOException, InterruptedException {
        return send(HttpRequest.newBuilder(uri(path))
                .header("Authorization", auth)
                .GET(), expectedStatus);
    }

    private void delete(String path, String auth, int expectedStatus)
            throws IOException, InterruptedException {
        send(HttpRequest.newBuilder(uri(path)).header("Authorization", auth).DELETE(), expectedStatus);
    }

    private String send(HttpRequest.Builder builder, int expectedStatus)
            throws IOException, InterruptedException {
        HttpResponse<String> response = httpClient.send(builder.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode())
                .as("unexpected status for %s", builder.build().uri())
                .isEqualTo(expectedStatus);
        return response.body();
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }
}

