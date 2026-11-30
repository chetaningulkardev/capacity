-- V2 — Data-integrity constraints.
--
-- Bean Validation already rejects these at the API boundary. Enforcing them in the
-- schema as well means the rules hold regardless of how the row was written — a manual
-- SQL fix, a future batch import, or a second client.

-- A team name is how planners identify a team; two teams called "Platform" is a defect.
ALTER TABLE teams
    ADD CONSTRAINT uk_team_name UNIQUE (name);

-- Allocation is a fraction of a full-time equivalent, never a percentage 0-100.
ALTER TABLE members
    ADD CONSTRAINT ck_member_allocation CHECK (allocation_percent >= 0 AND allocation_percent <= 1);

-- A sprint that ends before it starts would silently produce nonsense capacity.
ALTER TABLE sprints
    ADD CONSTRAINT ck_sprint_dates CHECK (end_date >= start_date);

ALTER TABLE sprints
    ADD CONSTRAINT ck_sprint_working_days CHECK (working_days >= 0);

ALTER TABLE sprints
    ADD CONSTRAINT ck_sprint_hours_per_day CHECK (hours_per_day > 0);

-- The focus factor scales net capacity; outside (0, 1] it stops meaning anything.
ALTER TABLE sprints
    ADD CONSTRAINT ck_sprint_focus_factor CHECK (focus_factor > 0 AND focus_factor <= 1);

ALTER TABLE ceremonies
    ADD CONSTRAINT ck_ceremony_hours CHECK (hours_per_member >= 0);

ALTER TABLE member_activities
    ADD CONSTRAINT ck_activity_hours CHECK (hours >= 0);

