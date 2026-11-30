package dev.chetaningulkar.capacity.model;

import java.util.List;

/**
 * How well one skill is covered in a sprint (story 7.4).
 *
 * The bus factor made concrete. A team's skills are recorded per member, but nothing put
 * them beside the sprint's actual availability, so "only Priya knows Terraform" stayed a
 * thing people half-remembered until the sprint she was on leave.
 *
 * @param holders        everyone on the team who lists this skill
 * @param availableHours effective hours those people actually have in this sprint, after
 *                       leave, holidays and ceremonies
 * @param risk           the conclusion, so a reader does not have to derive it
 */
public record SkillCoverage(
        String skill,
        List<String> holders,
        double availableHours,
        SkillRisk risk
) {
}
