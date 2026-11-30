package dev.chetaningulkar.capacity.model;

/**
 * A risk raised against a sprint.
 *
 * @param score  impact × probability, computed server-side so every client agrees
 * @param level  bucketed score, used for colour coding in the UI
 */
public record Risk(
        Long id,
        Long sprintId,
        String description,
        RiskLevel impact,
        RiskLevel probability,
        String mitigation,
        int score,
        RiskLevel level
) {
    public static Risk of(Long id, Long sprintId, String description, RiskLevel impact,
                          RiskLevel probability, String mitigation) {
        int score = impact.weight() * probability.weight();
        RiskLevel level = score >= 6 ? RiskLevel.HIGH : score >= 3 ? RiskLevel.MEDIUM : RiskLevel.LOW;
        return new Risk(id, sprintId, description, impact, probability, mitigation, score, level);
    }
}

