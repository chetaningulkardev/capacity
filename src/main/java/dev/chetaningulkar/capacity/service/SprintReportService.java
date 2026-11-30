package dev.chetaningulkar.capacity.service;

import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import dev.chetaningulkar.capacity.model.CommitmentHealth;
import dev.chetaningulkar.capacity.model.MemberCapacity;
import dev.chetaningulkar.capacity.model.SkillCoverage;
import dev.chetaningulkar.capacity.model.SkillRisk;
import dev.chetaningulkar.capacity.model.Sprint;
import dev.chetaningulkar.capacity.model.SprintCapacity;
import dev.chetaningulkar.capacity.model.StorySummary;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;

/**
 * Story 7.7 — the sprint report as a PDF a stakeholder will actually open.
 *
 * The CSV export exists and is the right format for somebody who wants to do their own
 * arithmetic. It is the wrong artefact for the person this is usually sent to, who wants
 * one page, in order, without opening a spreadsheet. Both exist because they answer
 * different questions.
 *
 * Laid out directly rather than by rendering HTML: that route needs a headless browser,
 * which is a Chromium install and a process pool to lay out one page of A4.
 *
 * Every figure comes from the same services the screen reads. Nothing is recomputed here —
 * a report that disagreed with the application it was exported from would be worse than no
 * report, because it travels further and is read by people who cannot check it.
 */
@Service
public class SprintReportService {

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMM yyyy");

    private static final Font TITLE = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 18);
    private static final Font HEADING = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 12);
    private static final Font BODY = FontFactory.getFont(FontFactory.HELVETICA, 10);
    private static final Font BODY_BOLD = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10);
    private static final Font MUTED = FontFactory.getFont(FontFactory.HELVETICA, 8, Font.NORMAL, Color.GRAY);

    private final PlanningDataService dataService;
    private final CapacityPlanningService capacityPlanningService;
    private final StoryService storyService;
    private final CommitmentHealthService commitmentHealthService;
    private final SkillCoverageService skillCoverageService;

    public SprintReportService(PlanningDataService dataService,
                               CapacityPlanningService capacityPlanningService,
                               StoryService storyService,
                               CommitmentHealthService commitmentHealthService,
                               SkillCoverageService skillCoverageService) {
        this.dataService = dataService;
        this.capacityPlanningService = capacityPlanningService;
        this.storyService = storyService;
        this.commitmentHealthService = commitmentHealthService;
        this.skillCoverageService = skillCoverageService;
    }

    public byte[] render(long sprintId) {
        Sprint sprint = dataService.getSprint(sprintId);
        SprintCapacity capacity = capacityPlanningService.calculateSprintCapacity(sprintId);
        StorySummary stories = storyService.summarise(sprintId);
        CommitmentHealth health = commitmentHealthService.evaluate(sprintId);

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document document = new Document(PageSize.A4, 48, 48, 48, 48);
        PdfWriter.getInstance(document, out);
        document.open();

        document.add(title(sprint));
        document.add(summaryTable(sprint, capacity, stories, health));
        document.add(heading("Capacity by member"));
        document.add(memberTable(capacity));
        document.add(heading("Skill coverage"));
        document.add(skillTable(sprintId));
        document.add(footer());

        document.close();
        return out.toByteArray();
    }

    private Paragraph title(Sprint sprint) {
        Paragraph paragraph = new Paragraph(sprint.name(), TITLE);
        paragraph.setSpacingAfter(4);
        Paragraph dates = new Paragraph(
                sprint.startDate().format(DATE) + " – " + sprint.endDate().format(DATE), MUTED);
        dates.setSpacingAfter(16);
        paragraph.add(dates);
        return paragraph;
    }

    private Paragraph heading(String text) {
        Paragraph paragraph = new Paragraph(text, HEADING);
        paragraph.setSpacingBefore(18);
        paragraph.setSpacingAfter(8);
        return paragraph;
    }

    /** The numbers a stakeholder came for, before any detail they did not ask for. */
    private PdfPTable summaryTable(Sprint sprint, SprintCapacity capacity,
                                   StorySummary stories, CommitmentHealth health) {
        PdfPTable table = new PdfPTable(2);
        table.setWidthPercentage(100);

        row(table, "Effective capacity", format(capacity.totalEffectiveHours()) + " hours");
        row(table, "Gross hours", format(capacity.totalGrossHours()) + " hours");
        row(table, "Lost to leave, holidays and ceremonies",
                format(capacity.totalGrossHours() - capacity.totalNetHours()) + " hours");
        row(table, "Focus factor", format(sprint.focusFactor() * 100) + "%");
        row(table, "Committed", format(stories.committedPoints()) + " points across "
                + stories.totalStories() + " stories");
        row(table, "Delivered", format(stories.deliveredPoints()) + " points ("
                + stories.doneStories() + " stories)");
        // The assessment, not just the inputs. A reader should not have to compare two
        // numbers to find out whether the sprint was over-committed.
        row(table, "Commitment health", health.level() + " — " + health.message());
        return table;
    }

    private PdfPTable memberTable(SprintCapacity capacity) {
        PdfPTable table = new PdfPTable(new float[]{3, 1.4f, 1.4f, 1.4f, 1.4f});
        table.setWidthPercentage(100);
        header(table, "Member", "Gross", "Leave", "Net", "Effective");

        for (MemberCapacity member : capacity.memberCapacities()) {
            cell(table, member.memberName(), BODY, Element.ALIGN_LEFT);
            cell(table, format(member.grossHours()), BODY, Element.ALIGN_RIGHT);
            cell(table, format(member.leaveHours() + member.trainingHours()), BODY, Element.ALIGN_RIGHT);
            cell(table, format(member.netHours()), BODY, Element.ALIGN_RIGHT);
            cell(table, format(member.effectiveHours()), BODY_BOLD, Element.ALIGN_RIGHT);
        }
        return table;
    }

    private PdfPTable skillTable(long sprintId) {
        PdfPTable table = new PdfPTable(new float[]{2, 3, 1.6f});
        table.setWidthPercentage(100);
        header(table, "Skill", "Who has it", "Risk");

        var coverage = skillCoverageService.coverageFor(sprintId);
        if (coverage.isEmpty()) {
            PdfPCell empty = new PdfPCell(new Phrase(
                    "No skills recorded against this team's members.", MUTED));
            empty.setColspan(3);
            empty.setPadding(6);
            table.addCell(empty);
            return table;
        }

        for (SkillCoverage skill : coverage) {
            cell(table, skill.skill(), BODY, Element.ALIGN_LEFT);
            cell(table, String.join(", ", skill.holders()), BODY, Element.ALIGN_LEFT);
            // Bold for anything that is not fine, so the exposed rows are findable on a
            // printed page where nothing can be sorted or filtered.
            cell(table, label(skill.risk()),
                    skill.risk() == SkillRisk.COVERED ? BODY : BODY_BOLD, Element.ALIGN_LEFT);
        }
        return table;
    }

    private static String label(SkillRisk risk) {
        return switch (risk) {
            case COVERED -> "Covered";
            case SINGLE_POINT -> "One person only";
            case UNCOVERED -> "Nobody available";
        };
    }

    private Paragraph footer() {
        Paragraph paragraph = new Paragraph(
                "Generated by Capacity Management on " + LocalDate.now().format(DATE)
                        + ". Figures are computed from the sprint's recorded leave, holidays, "
                        + "ceremonies and reserved hours.", MUTED);
        paragraph.setSpacingBefore(24);
        return paragraph;
    }

    private void header(PdfPTable table, String... labels) {
        for (String label : labels) {
            PdfPCell cell = new PdfPCell(new Phrase(label, BODY_BOLD));
            cell.setBackgroundColor(new Color(241, 245, 249));
            cell.setPadding(6);
            table.addCell(cell);
        }
    }

    private void row(PdfPTable table, String label, String value) {
        cell(table, label, BODY, Element.ALIGN_LEFT);
        cell(table, value, BODY_BOLD, Element.ALIGN_LEFT);
    }

    private void cell(PdfPTable table, String text, Font font, int alignment) {
        PdfPCell cell = new PdfPCell(new Phrase(text, font));
        cell.setPadding(6);
        cell.setHorizontalAlignment(alignment);
        table.addCell(cell);
    }

    private static String format(double value) {
        return String.format("%.1f", value);
    }
}
