package dev.chetaningulkar.capacity.api;

import dev.chetaningulkar.capacity.model.MemberCapacity;
import dev.chetaningulkar.capacity.model.SprintCapacity;
import dev.chetaningulkar.capacity.service.CapacityPlanningService;
import dev.chetaningulkar.capacity.service.SprintReportService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reports")
public class ReportingController {

    /** Excel needs a UTF-8 BOM to render non-ASCII names correctly. */
    private static final String UTF8_BOM = "\uFEFF";

    /** RFC 4180 line ending — Excel on Windows requires CRLF. */
    private static final String CRLF = "\r\n";

    private final CapacityPlanningService capacityPlanningService;
    private final SprintReportService sprintReportService;

    public ReportingController(CapacityPlanningService capacityPlanningService, SprintReportService sprintReportService) {
        this.capacityPlanningService = capacityPlanningService;
        this.sprintReportService = sprintReportService;
    }

    /**
     * Story 7.7 — the same sprint as a one-page PDF.
     *
     * Alongside the CSV rather than instead of it. The CSV is right for somebody who wants
     * to do their own arithmetic; this is for the person it gets forwarded to, who wants
     * the conclusion without opening a spreadsheet.
     */
    @GetMapping(value = "/sprints/{sprintId}/report.pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> exportSprintReportPdf(@PathVariable long sprintId) {
        byte[] pdf = sprintReportService.render(sprintId);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=sprint-" + sprintId + "-report.pdf")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }

    @GetMapping(value = "/sprints/{sprintId}/capacity.csv", produces = "text/csv")
    public ResponseEntity<String> exportSprintCapacityCsv(@PathVariable long sprintId) {
        SprintCapacity capacity = capacityPlanningService.calculateSprintCapacity(sprintId);

        StringBuilder csv = new StringBuilder(UTF8_BOM);
        csv.append("sprintId,sprintName,memberId,memberName,grossHours,leaveHours,")
                .append("trainingHours,ceremonyHours,holidayHours,reservedHours,netHours,effectiveHours")
                .append(CRLF);

        for (MemberCapacity row : capacity.memberCapacities()) {
            csv.append(capacity.sprintId()).append(',')
                    .append(escape(capacity.sprintName())).append(',')
                    .append(row.memberId()).append(',')
                    .append(escape(row.memberName())).append(',')
                    .append(row.grossHours()).append(',')
                    .append(row.leaveHours()).append(',')
                    .append(row.trainingHours()).append(',')
                    .append(row.ceremonyHours()).append(',')
                    .append(row.holidayHours()).append(',')
                    .append(row.reservedHours()).append(',')
                    .append(row.netHours()).append(',')
                    .append(row.effectiveHours()).append(CRLF);
        }

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=sprint-" + sprintId + "-capacity.csv")
                // The charset must be declared or the BOM above is wasted.
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv.toString());
    }

    /**
     * Quotes a CSV value and neutralises spreadsheet formula injection.
     *
     * A value such as {@code =cmd|'/c calc'!A1} would otherwise execute when the file is
     * opened in Excel, so any leading formula trigger is prefixed with a single quote.
     */
    private String escape(String input) {
        if (input == null) {
            return "";
        }
        String value = input;
        if (!value.isEmpty() && "=+-@\t\r".indexOf(value.charAt(0)) >= 0) {
            value = "'" + value;
        }
        return '"' + value.replace("\"", "\"\"") + '"';
    }
}
