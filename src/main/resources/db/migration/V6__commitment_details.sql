-- V6 — The commitment report's remaining fields.
--
-- V5 gave `sprint_commitments` a home for the team, scope, committed points and Jira
-- remark, but the report a team actually presents also carries the capacity it had, what
-- spilled over from the previous sprint, and what it needs from somebody else. Those
-- three were still only in the browser, so the printed report and the stored one differed.

ALTER TABLE sprint_commitments
    ADD COLUMN capacity_hours DOUBLE PRECISION DEFAULT 0 NOT NULL;

ALTER TABLE sprint_commitments
    ADD CONSTRAINT ck_commitment_capacity CHECK (capacity_hours >= 0);

ALTER TABLE sprint_commitments
    ADD COLUMN overspill VARCHAR(500);

ALTER TABLE sprint_commitments
    ADD COLUMN todo_support VARCHAR(1000);
