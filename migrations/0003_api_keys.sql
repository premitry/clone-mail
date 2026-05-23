-- Public API keys for programmatic access (developer integrations).
-- Plaintext key is shown ONCE at creation; only its SHA-256 hash is stored.

CREATE TABLE IF NOT EXISTS api_keys (
  id            TEXT PRIMARY KEY,         -- uuid
  name          TEXT NOT NULL,            -- human-friendly label
  prefix        TEXT NOT NULL,            -- first 8 chars (for display in admin)
  key_hash      TEXT NOT NULL UNIQUE,     -- sha-256 hex of the plaintext key
  created_at    INTEGER NOT NULL,
  last_used_at  INTEGER,
  rate_limit    INTEGER NOT NULL DEFAULT 60,  -- requests per minute
  enabled       INTEGER NOT NULL DEFAULT 1,
  webhook_url   TEXT,
  webhook_secret TEXT,
  note          TEXT
);

CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys (key_hash);
CREATE INDEX IF NOT EXISTS idx_api_keys_enabled ON api_keys (enabled);

-- Track which API key created an inbox so the same key can manage it.
ALTER TABLE inboxes ADD COLUMN api_key_id TEXT;
CREATE INDEX IF NOT EXISTS idx_inboxes_api_key ON inboxes (api_key_id);
