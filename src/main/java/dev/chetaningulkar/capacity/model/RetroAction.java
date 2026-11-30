package dev.chetaningulkar.capacity.model;

/** An improvement action agreed during a sprint retrospective. */
public record RetroAction(
        Long id,
        Long sprintId,
        String item,
        String category,
        String owner,
        boolean done
) {
}

