package dev.chetaningulkar.capacity.service;

import dev.chetaningulkar.capacity.model.Member;
import dev.chetaningulkar.capacity.model.MemberCapacity;
import dev.chetaningulkar.capacity.model.SkillCoverage;
import dev.chetaningulkar.capacity.model.SkillRisk;
import dev.chetaningulkar.capacity.model.Sprint;
import dev.chetaningulkar.capacity.model.SprintCapacity;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Story 7.4 — which skills a sprint is exposed on.
 *
 * Skills have been recorded per member since story 2.4, but nothing put them beside the
 * sprint's real availability. "Only Priya knows Terraform" stayed a thing people
 * half-remembered until the sprint she was on leave, at which point it became a surprise.
 *
 * The analysis is deliberately joined to computed capacity rather than to the member list.
 * A member who is on the team but has no hours this sprint does not cover anything, and a
 * count of people who *know* a skill is exactly the reassuring-but-wrong number that let
 * the gap go unnoticed.
 */
@Service
public class SkillCoverageService {

    /** Below this, a person is present in name only and cannot be relied on for a skill. */
    static final double MEANINGFUL_HOURS = 4.0;

    private final CapacityPlanningService capacityPlanningService;
    private final PlanningDataService dataService;

    public SkillCoverageService(CapacityPlanningService capacityPlanningService,
                                PlanningDataService dataService) {
        this.capacityPlanningService = capacityPlanningService;
        this.dataService = dataService;
    }

    public List<SkillCoverage> coverageFor(long sprintId) {
        SprintCapacity capacity = capacityPlanningService.calculateSprintCapacity(sprintId);
        Sprint sprint = dataService.getSprint(sprintId);
        List<Member> members = dataService.getMembersByTeam(sprint.teamId());

        Map<Long, Double> hoursByMember = new LinkedHashMap<>();
        for (MemberCapacity member : capacity.memberCapacities()) {
            hoursByMember.put(member.memberId(), member.effectiveHours());
        }

        // Keyed by the normalised skill so "AWS", "aws" and " AWS " are one skill rather
        // than three, each looking like a single point of failure.
        Map<String, Skill> skills = new LinkedHashMap<>();
        for (Member member : members) {
            for (String skill : parseSkills(member.skills())) {
                skills.computeIfAbsent(skill.toLowerCase(Locale.ROOT), key -> new Skill(skill))
                        .add(member.name(), hoursByMember.getOrDefault(member.id(), 0.0));
            }
        }

        List<SkillCoverage> coverage = new ArrayList<>();
        for (Skill skill : skills.values()) {
            coverage.add(new SkillCoverage(
                    skill.displayName,
                    List.copyOf(skill.holders),
                    Rounding.to2dp(skill.availableHours),
                    skill.risk()));
        }

        // Worst first: a list a planner reads top-down should open with what to act on.
        coverage.sort(Comparator
                .comparing((SkillCoverage entry) -> entry.risk().ordinal()).reversed()
                .thenComparing(SkillCoverage::skill));
        return coverage;
    }

    /**
     * Splits the free-text skills field.
     *
     * Free text because a fixed taxonomy is a maintenance burden nobody keeps up, and an
     * out-of-date list is worse than none. The cost is normalising here.
     */
    private static List<String> parseSkills(String raw) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(skill -> !skill.isEmpty())
                .toList();
    }

    /** Accumulates the people and hours behind one skill while scanning the team. */
    private static final class Skill {
        private final String displayName;
        private final List<String> holders = new ArrayList<>();
        private double availableHours;
        private int availableHolders;

        private Skill(String displayName) {
            this.displayName = displayName;
        }

        private void add(String memberName, double hours) {
            holders.add(memberName);
            availableHours += hours;
            if (hours >= MEANINGFUL_HOURS) {
                availableHolders++;
            }
        }

        private SkillRisk risk() {
            if (availableHolders == 0) {
                // Somebody on the team has the skill, but nobody who has it is actually
                // available. Worse than a single point of failure: it is already failing.
                return SkillRisk.UNCOVERED;
            }
            return holders.size() == 1 ? SkillRisk.SINGLE_POINT : SkillRisk.COVERED;
        }
    }
}
