package dev.chetaningulkar.capacity.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/** Raising a cross-team dependency (story 7.6). */
public record DependencyRequest(
        @NotNull Long blockingTeamId,
        Long sprintId,
        @NotBlank @Size(max = 500) String description,
        LocalDate neededBy
) {
}
