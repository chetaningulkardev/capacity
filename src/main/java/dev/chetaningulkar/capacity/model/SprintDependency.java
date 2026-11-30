package dev.chetaningulkar.capacity.model;

import java.time.LocalDate;

/**
 * One team waiting on another (story 7.6).
 *
 * Recorded from the blocked side, because that is who feels it and who chases it. A team
 * is rarely motivated to record work it is blocking, so a board built the other way round
 * would stay empty.
 *
 * @param neededBy when the blocked team needs it; null when nobody has committed to a date
 */
public record SprintDependency(
        Long id,
        long blockedTeamId,
        String blockedTeamName,
        long blockingTeamId,
        String blockingTeamName,
        Long sprintId,
        String description,
        LocalDate neededBy,
        DependencyStatus status,
        long version
) {
}
