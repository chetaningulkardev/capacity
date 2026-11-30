package dev.chetaningulkar.capacity.api.dto;

import dev.chetaningulkar.capacity.model.BurndownPoint;
import dev.chetaningulkar.capacity.model.Ceremony;
import dev.chetaningulkar.capacity.model.DailyCapacityOverride;
import dev.chetaningulkar.capacity.model.Member;
import dev.chetaningulkar.capacity.model.MemberActivity;
import dev.chetaningulkar.capacity.model.PublicHoliday;
import dev.chetaningulkar.capacity.model.ReservedHours;
import dev.chetaningulkar.capacity.model.RetroAction;
import dev.chetaningulkar.capacity.model.Risk;
import dev.chetaningulkar.capacity.model.Sprint;
import dev.chetaningulkar.capacity.model.SprintCommitment;
import dev.chetaningulkar.capacity.model.Story;
import dev.chetaningulkar.capacity.model.Team;
import dev.chetaningulkar.capacity.model.TeamSettings;

import java.time.Instant;
import java.util.List;

/**
 * Everything the server holds, in one document.
 *
 * The previous "Full Backup" exported browser {@code localStorage}, so it contained the
 * sprint goals somebody had typed but none of the teams, members, sprints or stories the
 * server actually owned — restoring it onto a new machine produced an empty application.
 *
 * @param version bumped whenever the shape changes, so a restore can refuse a file it
 *                does not understand rather than importing it wrongly
 */
public record BackupSnapshot(
        int version,
        Instant exportedAt,
        List<Team> teams,
        List<TeamSettings> teamSettings,
        List<Member> members,
        List<Sprint> sprints,
        List<MemberActivity> activities,
        List<Ceremony> ceremonies,
        List<PublicHoliday> holidays,
        List<Story> stories,
        List<Risk> risks,
        List<RetroAction> retroActions,
        List<ReservedHours> reservedHours,
        List<DailyCapacityOverride> dailyCapacityOverrides,
        List<BurndownPoint> burndownPoints,
        List<SprintCommitment> commitments
) {
    public static final int CURRENT_VERSION = 1;
}
