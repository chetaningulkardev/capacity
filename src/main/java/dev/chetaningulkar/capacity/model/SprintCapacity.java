package dev.chetaningulkar.capacity.model;

import java.util.List;

public record SprintCapacity(
        long sprintId,
        String sprintName,
        double focusFactor,
        double totalGrossHours,
        double totalNetHours,
        double totalEffectiveHours,
        List<MemberCapacity> memberCapacities
) {
}

