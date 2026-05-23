-- Domains table: replaces SUPPORTED_DOMAINS env var so admins can add /
-- remove domains at runtime without redeploying.

CREATE TABLE IF NOT EXISTS domains (
  domain      TEXT PRIMARY KEY,
  added_at    INTEGER NOT NULL,
  enabled     INTEGER NOT NULL DEFAULT 1,  -- 0 disabled, 1 enabled
  note        TEXT
);

CREATE INDEX IF NOT EXISTS idx_domains_enabled ON domains (enabled);

-- Seed the default domain. Use INSERT OR IGNORE so re-running this migration
-- (or running on a database that already has it) is a no-op.
INSERT OR IGNORE INTO domains (domain, added_at, enabled, note)
VALUES ('emailnih.net', CAST(strftime('%s','now') AS INTEGER), 1, 'Default domain');
