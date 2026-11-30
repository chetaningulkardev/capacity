package dev.chetaningulkar.capacity.api.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record CreateHolidayRequest(
        @NotNull(message = "Holiday date is required")
        @JsonFormat(pattern = "yyyy-MM-dd")
        LocalDate date,

        @NotBlank(message = "Holiday name is required")
        @Size(max = 255, message = "Holiday name must be 255 characters or fewer")
        String name
) {
}

