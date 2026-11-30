package dev.chetaningulkar.capacity.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateRetroActionRequest(
        @NotBlank(message = "Action item is required")
        @Size(max = 1000, message = "Action item must be 1000 characters or fewer")
        String item,

        @Size(max = 64, message = "Category must be 64 characters or fewer")
        String category,

        @Size(max = 255, message = "Owner must be 255 characters or fewer")
        String owner,

        Boolean done
) {
}

