package dev.chetaningulkar.capacity.model;

/** Hours held back from sprint work for support, on-call or BAU. */
public record ReservedHours(long id, long sprintId, long memberId, String memberName, double hours) {
}
