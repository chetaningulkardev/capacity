-- V7 — Optimistic locking on the records two planners can edit at the same time.
--
-- Until now the last write won silently: two people opening the same sprint and saving a
-- minute apart produced one set of changes and no indication that the other was lost.
-- Hibernate checks and increments this column on every update, so the second save fails
-- loudly with a 409 instead of overwriting work nobody knew about.
--
-- Defaulted to 0 so existing rows are valid immediately and no backfill is needed.

ALTER TABLE teams
    ADD COLUMN version BIGINT DEFAULT 0 NOT NULL;

ALTER TABLE members
    ADD COLUMN version BIGINT DEFAULT 0 NOT NULL;

ALTER TABLE sprints
    ADD COLUMN version BIGINT DEFAULT 0 NOT NULL;

ALTER TABLE stories
    ADD COLUMN version BIGINT DEFAULT 0 NOT NULL;

ALTER TABLE risks
    ADD COLUMN version BIGINT DEFAULT 0 NOT NULL;

ALTER TABLE retro_actions
    ADD COLUMN version BIGINT DEFAULT 0 NOT NULL;

ALTER TABLE team_settings
    ADD COLUMN version BIGINT DEFAULT 0 NOT NULL;

ALTER TABLE sprint_commitments
    ADD COLUMN version BIGINT DEFAULT 0 NOT NULL;
