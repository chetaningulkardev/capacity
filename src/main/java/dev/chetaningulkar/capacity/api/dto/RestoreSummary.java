package dev.chetaningulkar.capacity.api.dto;

/** What a restore actually wrote, so the UI can report more than "done". */
public record RestoreSummary(
        int teams,
        int members,
        int sprints,
        int activities,
        int ceremonies,
        int holidays,
        int stories,
        int risks,
        int retroActions,
        int reservedHours,
        int dailyCapacityOverrides,
        int burndownPoints,
        int commitments
) {
}
