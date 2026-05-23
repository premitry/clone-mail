export interface Env {
  DB: D1Database;
  KV: KVNamespace;
  ASSETS: Fetcher;

  // Vars
  DOMAIN: string;
  SUPPORTED_DOMAINS: string;
  MESSAGE_TTL_HOURS: string;
  INBOX_TTL_HOURS: string;
  MAX_MESSAGES_PER_INBOX: string;
  MAX_MESSAGE_SIZE_BYTES: string;
  SITE_NAME: string;
  DEFAULT_LANG: string;

  // Secrets
  ADMIN_TOKEN?: string;
  TURNSTILE_SECRET?: string;
}

export interface InboxRow {
  address: string;
  token: string;
  created_at: number;
  expires_at: number;
  last_seen_at: number;
}

export interface MessageRow {
  id: string;
  address: string;
  from_addr: string;
  from_name: string | null;
  to_addr: string;
  subject: string | null;
  preview: string | null;
  text_body: string | null;
  html_body: string | null;
  raw_size: number;
  received_at: number;
  expires_at: number;
  read_at: number | null;
  attachments_json: string | null;
}

export interface AttachmentMeta {
  filename: string;
  mimeType: string;
  size: number;
}

export interface DomainRow {
  domain: string;
  added_at: number;
  enabled: number; // 0 = disabled, 1 = enabled
  note: string | null;
}

export interface AdminDomainStat {
  domain: string;
  enabled: number;
  inboxes: number;
  active_inboxes: number;
  messages: number;
  active_messages: number;
}

export interface AdminInboxRow extends InboxRow {
  message_count: number;
  unread_count: number;
}

export interface ApiKeyRow {
  id: string;
  name: string;
  prefix: string;
  key_hash: string;
  created_at: number;
  last_used_at: number | null;
  rate_limit: number;
  enabled: number;
  webhook_url: string | null;
  webhook_secret: string | null;
  note: string | null;
}

export interface ApiKeyPublic {
  id: string;
  name: string;
  prefix: string;
  created_at: number;
  last_used_at: number | null;
  rate_limit: number;
  enabled: number;
  webhook_url: string | null;
  has_webhook_secret: boolean;
  note: string | null;
}
