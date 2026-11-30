package dev.chetaningulkar.capacity.api.dto;

import dev.chetaningulkar.capacity.model.Confidence;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Numbers are boxed so a caller may leave them out entirely: a record with a primitive
 * component rejects a body that omits it, and "no capacity recorded yet" is a normal
 * state for a commitment row being drafted.
 */
public record CommitmentRequest(
        @NotBlank @Size(max = 255) String teamName,
        @Size(max = 1000) String scope,
        @DecimalMin("0.0") Double committedPoints,
        Confidence confidence,
        @Size(max = 64) String remarksJira,
        @DecimalMin("0.0") Double capacityHours,
        @Size(max = 500) String overspill,
        @Size(max = 1000) String todoSupport,
        Integer position
) {
}
