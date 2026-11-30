package dev.chetaningulkar.capacity.api.dto;

import dev.chetaningulkar.capacity.model.StoryStatus;
import dev.chetaningulkar.capacity.model.StoryType;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Create/update payload for a story. The same shape serves both, because a story has no
 * server-assigned fields a client is forbidden from setting.
 *
 * @param memberId assignee id, or {@code null} for unassigned
 */
public record StoryRequest(
        @NotBlank(message = "Story title is required")
        @Size(max = 500, message = "Story title must be 500 characters or fewer")
        String title,

        @NotNull(message = "Story type is required")
        StoryType type,

        Long memberId,

        @DecimalMin(value = "0.5", message = "Story points must be at least 0.5")
        double storyPoints,

        @Min(value = 1, message = "Complexity must be between 1 and 5")
        @Max(value = 5, message = "Complexity must be between 1 and 5")
        int complexity,

        @NotNull(message = "Status is required")
        StoryStatus status,

        @Size(max = 1000, message = "Acceptance criteria must be 1000 characters or fewer")
        String acceptance,

        /**
         * The version the client read, or {@code null} to skip the check.
         *
         * Optional so an older client still works, but sending it is what turns a lost
         * update into a 409 the user can act on.
         */
        Long version
) {
}

