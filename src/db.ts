import type { Env, InboxRow, MessageRow } from "./types";
import { generateToken, nowSec } from "./utils";

export async function createInbox(
  env: Env,
  address: string,
  ttlSeconds: number,
): Promise<InboxRow> {
  const now = nowSec();
  const token = generateToken();
  const row: InboxRow = {
    address,
    token,
    created_at: now,
    expires_at: now + ttlSeconds,
    last_seen_at: now,
  };
  await env.DB.prepare(
    `INSERT INTO inboxes (address, token, created_at, expires_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(row.address, row.token, row.created_at, row.expires_at, row.last_seen_at)
    .run();

  await env.DB.prepare(
    `UPDATE stats SET value = value + 1 WHERE key = 'total_inboxes'`,
  ).run();

  return row;
}

export async function getInboxByAddress(env: Env, address: string): Promise<InboxRow | null> {
  const row = await env.DB.prepare(
    `SELECT * FROM inboxes WHERE address = ?`,
  )
    .bind(address.toLowerCase())
    .first<InboxRow>();
  return row ?? null;
}

export async function getInboxByToken(env: Env, token: string): Promise<InboxRow | null> {
  const row = await env.DB.prepare(
    `SELECT * FROM inboxes WHERE token = ?`,
  )
    .bind(token)
    .first<InboxRow>();
  return row ?? null;
}

export async function refreshInbox(env: Env, address: string, extraSeconds: number): Promise<void> {
  const now = nowSec();
  await env.DB.prepare(
    `UPDATE inboxes
       SET last_seen_at = ?,
           expires_at   = MAX(expires_at, ? + ?)
     WHERE address = ?`,
  )
    .bind(now, now, extraSeconds, address.toLowerCase())
    .run();
}

export async function deleteInbox(env: Env, address: string): Promise<void> {
  const addr = address.toLowerCase();
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM messages WHERE address = ?`).bind(addr),
    env.DB.prepare(`DELETE FROM inboxes WHERE address = ?`).bind(addr),
  ]);
}

export async function listMessages(
  env: Env,
  address: string,
  limit = 50,
): Promise<MessageRow[]> {
  const result = await env.DB.prepare(
    `SELECT id, address, from_addr, from_name, to_addr, subject, preview,
            NULL AS text_body, NULL AS html_body, raw_size, received_at,
            expires_at, read_at, attachments_json
       FROM messages
      WHERE address = ?
      ORDER BY received_at DESC
      LIMIT ?`,
  )
    .bind(address.toLowerCase(), limit)
    .all<MessageRow>();
  return result.results ?? [];
}

export async function getMessage(
  env: Env,
  address: string,
  id: string,
): Promise<MessageRow | null> {
  const row = await env.DB.prepare(
    `SELECT * FROM messages WHERE id = ? AND address = ?`,
  )
    .bind(id, address.toLowerCase())
    .first<MessageRow>();
  return row ?? null;
}

export async function markMessageRead(env: Env, address: string, id: string): Promise<void> {
  const now = nowSec();
  await env.DB.prepare(
    `UPDATE messages SET read_at = COALESCE(read_at, ?) WHERE id = ? AND address = ?`,
  )
    .bind(now, id, address.toLowerCase())
    .run();
}

export async function deleteMessage(env: Env, address: string, id: string): Promise<void> {
  await env.DB.prepare(
    `DELETE FROM messages WHERE id = ? AND address = ?`,
  )
    .bind(id, address.toLowerCase())
    .run();
}

export async function insertMessage(env: Env, m: MessageRow): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO messages (
        id, address, from_addr, from_name, to_addr, subject, preview,
        text_body, html_body, raw_size, received_at, expires_at,
        read_at, attachments_json
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      m.id,
      m.address,
      m.from_addr,
      m.from_name,
      m.to_addr,
      m.subject,
      m.preview,
      m.text_body,
      m.html_body,
      m.raw_size,
      m.received_at,
      m.expires_at,
      m.read_at,
      m.attachments_json,
    )
    .run();

  await env.DB.prepare(
    `UPDATE stats SET value = value + 1 WHERE key = 'total_messages'`,
  ).run();
}

export async function trimInboxToCap(env: Env, address: string, cap: number): Promise<void> {
  await env.DB.prepare(
    `DELETE FROM messages
      WHERE address = ?
        AND id NOT IN (
          SELECT id FROM messages
           WHERE address = ?
           ORDER BY received_at DESC
           LIMIT ?
        )`,
  )
    .bind(address.toLowerCase(), address.toLowerCase(), cap)
    .run();
}

export async function cleanupExpired(env: Env): Promise<{ messages: number; inboxes: number }> {
  const now = nowSec();
  const m = await env.DB.prepare(`DELETE FROM messages WHERE expires_at <= ?`).bind(now).run();
  const i = await env.DB.prepare(`DELETE FROM inboxes  WHERE expires_at <= ?`).bind(now).run();
  return {
    messages: m.meta?.changes ?? 0,
    inboxes: i.meta?.changes ?? 0,
  };
}

export async function getStats(env: Env): Promise<{ total_inboxes: number; total_messages: number; active_inboxes: number; active_messages: number }> {
  const now = nowSec();
  const totals = await env.DB.prepare(`SELECT key, value FROM stats`).all<{ key: string; value: number }>();
  const totalsMap = Object.fromEntries((totals.results ?? []).map((r) => [r.key, r.value]));
  const active = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM inboxes  WHERE expires_at > ?) AS ai,
       (SELECT COUNT(*) FROM messages WHERE expires_at > ?) AS am`,
  )
    .bind(now, now)
    .first<{ ai: number; am: number }>();
  return {
    total_inboxes: totalsMap["total_inboxes"] ?? 0,
    total_messages: totalsMap["total_messages"] ?? 0,
    active_inboxes: active?.ai ?? 0,
    active_messages: active?.am ?? 0,
  };
}
