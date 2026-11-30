package dev.chetaningulkar.capacity.model;

import java.time.LocalDate;

public record MemberActivity(long id, long memberId, long sprintId, ActivityType type, double hours, LocalDate activityDate) {
}

