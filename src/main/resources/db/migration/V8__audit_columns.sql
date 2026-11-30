-- V8 — Per-row provenance.
--
-- `audit_events` records what happened, but the rows themselves carry no history: looking
-- at a sprint tells you nothing about who created it or when it was last touched, and
-- answering "when did this change?" meant reading the whole trail.
--
-- Nullable and undefaulted on purpose: rows that existed before this migration genuinely
-- have no known author, and inventing one would be worse than admitting it.

ALTER TABLE teams ADD COLUMN created_at TIMESTAMP;
ALTER TABLE teams ADD COLUMN updated_at TIMESTAMP;
ALTER TABLE teams ADD COLUMN created_by VARCHAR(64);
ALTER TABLE teams ADD COLUMN updated_by VARCHAR(64);

ALTER TABLE members ADD COLUMN created_at TIMESTAMP;
ALTER TABLE members ADD COLUMN updated_at TIMESTAMP;
ALTER TABLE members ADD COLUMN created_by VARCHAR(64);
ALTER TABLE members ADD COLUMN updated_by VARCHAR(64);

ALTER TABLE sprints ADD COLUMN created_at TIMESTAMP;
ALTER TABLE sprints ADD COLUMN updated_at TIMESTAMP;
ALTER TABLE sprints ADD COLUMN created_by VARCHAR(64);
ALTER TABLE sprints ADD COLUMN updated_by VARCHAR(64);

ALTER TABLE stories ADD COLUMN created_at TIMESTAMP;
ALTER TABLE stories ADD COLUMN updated_at TIMESTAMP;
ALTER TABLE stories ADD COLUMN created_by VARCHAR(64);
ALTER TABLE stories ADD COLUMN updated_by VARCHAR(64);

ALTER TABLE risks ADD COLUMN created_at TIMESTAMP;
ALTER TABLE risks ADD COLUMN updated_at TIMESTAMP;
ALTER TABLE risks ADD COLUMN created_by VARCHAR(64);
ALTER TABLE risks ADD COLUMN updated_by VARCHAR(64);

ALTER TABLE retro_actions ADD COLUMN created_at TIMESTAMP;
ALTER TABLE retro_actions ADD COLUMN updated_at TIMESTAMP;
ALTER TABLE retro_actions ADD COLUMN created_by VARCHAR(64);
ALTER TABLE retro_actions ADD COLUMN updated_by VARCHAR(64);

ALTER TABLE sprint_commitments ADD COLUMN created_at TIMESTAMP;
ALTER TABLE sprint_commitments ADD COLUMN updated_at TIMESTAMP;
ALTER TABLE sprint_commitments ADD COLUMN created_by VARCHAR(64);
ALTER TABLE sprint_commitments ADD COLUMN updated_by VARCHAR(64);

ALTER TABLE team_settings ADD COLUMN created_at TIMESTAMP;
ALTER TABLE team_settings ADD COLUMN updated_at TIMESTAMP;
ALTER TABLE team_settings ADD COLUMN created_by VARCHAR(64);
ALTER TABLE team_settings ADD COLUMN updated_by VARCHAR(64);

-- "What changed recently?" is the question these columns exist to answer.
CREATE INDEX idx_sprints_updated_at ON sprints (updated_at);
CREATE INDEX idx_stories_updated_at ON stories (updated_at);
