package dev.chetaningulkar.capacity.model;

/**
 * A sprint's real capacity beside its hypothetical one, and the difference.
 *
 * Both figures are returned together rather than leaving the client to hold the baseline
 * from an earlier request. A client that cached it would eventually show a comparison
 * against a plan that had since changed, which is worse than showing nothing: the
 * difference would look like the effect of the scenario.
 *
 * @param deltaEffectiveHours scenario minus baseline; negative means capacity is lost
 * @param deltaStoryPoints    the same figure in the unit teams actually commit in
 */
public record ScenarioComparison(
        SprintCapacity baseline,
        SprintCapacity scenario,
        double deltaEffectiveHours,
        double deltaStoryPoints
) {
}
