package dev.chetaningulkar.capacity.api.dto;

public record LeaveTodayRow(
        long teamId,
        String teamName,
        long memberId,
        String memberName,
        long sprintId,
        String sprintName,
        double hours,
        String date
) {
}

