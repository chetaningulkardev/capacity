package dev.chetaningulkar.capacity.model;

public record Member(
        long id,
        long teamId,
        String name,
        double allocationPercent,
        /** Job role, e.g. "Developer". Drives the staffing view and member search. */
        String role,
        /** Free-text, comma-separated skills used to spot gaps in a sprint. */
        String skills
) {
    /** A member with no profile filled in yet. */
    public Member(long id, long teamId, String name, double allocationPercent) {
        this(id, teamId, name, allocationPercent, null, null);
    }
}
