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
