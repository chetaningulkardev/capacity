package dev.chetaningulkar.capacity.model;

/**
 * A unit of sprint work.
 *
 * @param memberId the assignee, or {@code null} when the story is unassigned
 */
public record Story(
        Long id,
        Long sprintId,
        Long memberId,
        String title,
        StoryType type,
        double storyPoints,
        int complexity,
        StoryStatus status,
        String acceptance,
        /** The row version the client read; send it back to detect a lost update. */
        long version
) {
    public Story(Long id, Long sprintId, Long memberId, String title, StoryType type,
                 double storyPoints, int complexity, StoryStatus status, String acceptance) {
        this(id, sprintId, memberId, title, type, storyPoints, complexity, status, acceptance, 0L);
    }
}

