package dev.chetaningulkar.capacity.model;

import java.time.LocalDate;

/** A non-working day that applies to every member of a team. */
public record PublicHoliday(
        Long id,
        Long teamId,
        LocalDate date,
        String name
) {
}

