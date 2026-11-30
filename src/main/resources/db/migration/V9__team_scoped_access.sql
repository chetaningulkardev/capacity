-- V9 — Team-scoped access.
--
-- Roles said what a person may do; nothing said which teams they may do it to. Any
-- planner could rename another department's team, delete its sprints or read its capacity,
-- which is fine for one team in one room and wrong the moment a second team exists.
--
-- Two pieces:
--   * `all_teams` marks a user as unrestricted — the administrator case, and the value
--     every existing row keeps so this migration cannot lock anybody out of their own
--     installation;
--   * `user_teams` lists the teams a restricted user may reach.
--
-- Defaulting to TRUE is deliberate: a security change that silently removes access from
-- everybody already using the system gets reverted, not adopted. Scoping is opt-in per
-- user, and the API refuses to leave a restricted user with no teams at all.

ALTER TABLE users
    ADD COLUMN all_teams BOOLEAN DEFAULT TRUE NOT NULL;

CREATE TABLE user_teams (
    user_id BIGINT NOT NULL,
    team_id BIGINT NOT NULL,
    PRIMARY KEY (user_id, team_id),
    CONSTRAINT fk_user_teams_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_user_teams_team FOREIGN KEY (team_id) REFERENCES teams (id)
);

-- The question asked on every request is "which teams may this user reach?", so the
-- index follows the user.
CREATE INDEX idx_user_teams_user ON user_teams (user_id);
