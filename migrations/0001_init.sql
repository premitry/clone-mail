-- Inbox addresses (one row per generated temp email address)
CREATE TABLE IF NOT EXISTS inboxes (
  address       TEXT PRIMARY KEY,         -- full email, e.g. xyz@emailnih.net
  token         TEXT NOT NULL UNIQUE,     -- private token used by the client to access the inbox
  created_at    INTEGER NOT NULL,         -- unix seconds
  expires_at    INTEGER NOT NULL,         -- unix seconds
  last_seen_at  INTEGER NOT NULL          -- unix seconds, refreshed on poll
);

CREATE INDEX IF NOT EXISTS idx_inboxes_expires_at ON inboxes (expires_at);
CREATE INDEX IF NOT EXISTS idx_inboxes_token ON inboxes (token);

-- Received messages
CREATE TABLE IF NOT EXISTS messages (
  id            TEXT PRIMARY KEY,         -- uuid
  address       TEXT NOT NULL,            -- recipient inbox address
  from_addr     TEXT NOT NULL,
  from_name     TEXT,
  to_addr       TEXT NOT NULL,
  subject       TEXT,
  preview       TEXT,                     -- short text snippet
  text_body     TEXT,
  html_body     TEXT,
  raw_size      INTEGER NOT NULL DEFAULT 0,
  received_at   INTEGER NOT NULL,         -- unix seconds
  expires_at    INTEGER NOT NULL,         -- unix seconds
  read_at       INTEGER,
  attachments_json TEXT                   -- JSON array of {filename, mimeType, size}
);

CREATE INDEX IF NOT EXISTS idx_messages_address ON messages (address, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_expires_at ON messages (expires_at);

-- Lightweight stats
CREATE TABLE IF NOT EXISTS stats (
  key   TEXT PRIMARY KEY,
  value INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO stats (key, value) VALUES ('total_inboxes', 0);
INSERT OR IGNORE INTO stats (key, value) VALUES ('total_messages', 0);
