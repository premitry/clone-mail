import type {
  Env,
  InboxRow,
  MessageRow,
  DomainRow,
  AdminDomainStat,
  AdminInboxRow,
  ApiKeyRow,
} from "./types";
import { generateToken, nowSec, sha256Hex, uuid } from "./utils";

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



// ---------------------------------------------------------------------------
// Domain management (multi-domain admin support)
// ---------------------------------------------------------------------------

export async function listDomains(
  env: Env,
  opts: { onlyEnabled?: boolean } = {},
): Promise<DomainRow[]> {
  const sql = opts.onlyEnabled
    ? `SELECT * FROM domains WHERE enabled = 1 ORDER BY domain ASC`
    : `SELECT * FROM domains ORDER BY domain ASC`;
  const res = await env.DB.prepare(sql).all<DomainRow>();
  return res.results ?? [];
}

export async function listEnabledDomainNames(env: Env): Promise<string[]> {
  const rows = await listDomains(env, { onlyEnabled: true });
  return rows.map((r) => r.domain.toLowerCase());
}

export async function getDomain(env: Env, domain: string): Promise<DomainRow | null> {
  const row = await env.DB.prepare(`SELECT * FROM domains WHERE domain = ?`)
    .bind(domain.toLowerCase())
    .first<DomainRow>();
  return row ?? null;
}

export async function isDomainEnabled(env: Env, domain: string): Promise<boolean> {
  const row = await env.DB.prepare(
    `SELECT enabled FROM domains WHERE domain = ?`,
  )
    .bind(domain.toLowerCase())
    .first<{ enabled: number }>();
  return !!row && row.enabled === 1;
}

export async function addDomain(
  env: Env,
  domain: string,
  note: string | null,
  enabled = true,
): Promise<DomainRow> {
  const now = nowSec();
  const d = domain.toLowerCase();
  await env.DB.prepare(
    `INSERT INTO domains (domain, added_at, enabled, note)
     VALUES (?, ?, ?, ?)`,
  )
    .bind(d, now, enabled ? 1 : 0, note)
    .run();
  return { domain: d, added_at: now, enabled: enabled ? 1 : 0, note };
}

export async function updateDomain(
  env: Env,
  domain: string,
  fields: { enabled?: boolean; note?: string | null },
): Promise<void> {
  const sets: string[] = [];
  const binds: unknown[] = [];
  if (fields.enabled !== undefined) {
    sets.push("enabled = ?");
    binds.push(fields.enabled ? 1 : 0);
  }
  if (fields.note !== undefined) {
    sets.push("note = ?");
    binds.push(fields.note);
  }
  if (!sets.length) return;
  binds.push(domain.toLowerCase());
  await env.DB.prepare(
    `UPDATE domains SET ${sets.join(", ")} WHERE domain = ?`,
  )
    .bind(...binds)
    .run();
}

export async function deleteDomain(env: Env, domain: string, opts: { cascade?: boolean } = {}): Promise<{ inboxes_removed: number; messages_removed: number }> {
  const d = domain.toLowerCase();
  let inboxes = 0;
  let messages = 0;
  if (opts.cascade) {
    const m = await env.DB.prepare(
      `DELETE FROM messages WHERE address LIKE '%@' || ?`,
    )
      .bind(d)
      .run();
    const i = await env.DB.prepare(
      `DELETE FROM inboxes WHERE address LIKE '%@' || ?`,
    )
      .bind(d)
      .run();
    messages = m.meta?.changes ?? 0;
    inboxes = i.meta?.changes ?? 0;
  }
  await env.DB.prepare(`DELETE FROM domains WHERE domain = ?`).bind(d).run();
  return { inboxes_removed: inboxes, messages_removed: messages };
}

export async function countInboxesForDomain(env: Env, domain: string): Promise<number> {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS c FROM inboxes WHERE address LIKE '%@' || ?`,
  )
    .bind(domain.toLowerCase())
    .first<{ c: number }>();
  return row?.c ?? 0;
}

// Bootstrap: ensure at least the env-listed domains exist in the table.
// Safe to call repeatedly; INSERT OR IGNORE makes it a no-op when present.
export async function seedDomainsFromEnv(env: Env, defaults: string[]): Promise<void> {
  if (!defaults.length) return;
  const now = nowSec();
  const stmts = defaults.map((d) =>
    env.DB.prepare(
      `INSERT OR IGNORE INTO domains (domain, added_at, enabled, note)
       VALUES (?, ?, 1, ?)`,
    ).bind(d.toLowerCase(), now, "Seeded from env"),
  );
  if (stmts.length) await env.DB.batch(stmts);
}

// ---------------------------------------------------------------------------
// Admin queries
// ---------------------------------------------------------------------------

export async function listInboxesAdmin(
  env: Env,
  opts: { q?: string; domain?: string; limit?: number; offset?: number } = {},
): Promise<{ rows: AdminInboxRow[]; total: number }> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const offset = Math.max(opts.offset ?? 0, 0);
  const where: string[] = [];
  const binds: unknown[] = [];
  if (opts.q) {
    where.push("i.address LIKE ?");
    binds.push(`%${opts.q.toLowerCase()}%`);
  }
  if (opts.domain) {
    where.push("i.address LIKE '%@' || ?");
    binds.push(opts.domain.toLowerCase());
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const totalRow = await env.DB.prepare(
    `SELECT COUNT(*) AS c FROM inboxes i ${whereSql}`,
  )
    .bind(...binds)
    .first<{ c: number }>();

  const sql = `
    SELECT i.address, i.token, i.created_at, i.expires_at, i.last_seen_at,
           (SELECT COUNT(*) FROM messages m WHERE m.address = i.address) AS message_count,
           (SELECT COUNT(*) FROM messages m WHERE m.address = i.address AND m.read_at IS NULL) AS unread_count
      FROM inboxes i
      ${whereSql}
     ORDER BY i.last_seen_at DESC
     LIMIT ? OFFSET ?`;
  const rows = await env.DB.prepare(sql)
    .bind(...binds, limit, offset)
    .all<AdminInboxRow>();
  return { rows: rows.results ?? [], total: totalRow?.c ?? 0 };
}

export async function getStatsRich(env: Env): Promise<{
  total_inboxes: number;
  total_messages: number;
  active_inboxes: number;
  active_messages: number;
  domains: AdminDomainStat[];
  recent_messages_24h: number;
  recent_inboxes_24h: number;
}> {
  const now = nowSec();
  const day = now - 86400;
  const totals = await env.DB.prepare(`SELECT key, value FROM stats`).all<{ key: string; value: number }>();
  const totalsMap = Object.fromEntries((totals.results ?? []).map((r) => [r.key, r.value]));

  const active = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM inboxes  WHERE expires_at > ?) AS ai,
       (SELECT COUNT(*) FROM messages WHERE expires_at > ?) AS am,
       (SELECT COUNT(*) FROM messages WHERE received_at > ?) AS rm,
       (SELECT COUNT(*) FROM inboxes WHERE created_at > ?) AS ri`,
  )
    .bind(now, now, day, day)
    .first<{ ai: number; am: number; rm: number; ri: number }>();

  // Per-domain counts
  const domainsRows = await env.DB.prepare(
    `SELECT d.domain, d.enabled,
            (SELECT COUNT(*) FROM inboxes  i WHERE i.address LIKE '%@' || d.domain) AS inboxes,
            (SELECT COUNT(*) FROM inboxes  i WHERE i.address LIKE '%@' || d.domain AND i.expires_at > ?) AS active_inboxes,
            (SELECT COUNT(*) FROM messages m WHERE m.address LIKE '%@' || d.domain) AS messages,
            (SELECT COUNT(*) FROM messages m WHERE m.address LIKE '%@' || d.domain AND m.expires_at > ?) AS active_messages
       FROM domains d
      ORDER BY d.domain ASC`,
  )
    .bind(now, now)
    .all<AdminDomainStat>();

  return {
    total_inboxes: totalsMap["total_inboxes"] ?? 0,
    total_messages: totalsMap["total_messages"] ?? 0,
    active_inboxes: active?.ai ?? 0,
    active_messages: active?.am ?? 0,
    domains: domainsRows.results ?? [],
    recent_messages_24h: active?.rm ?? 0,
    recent_inboxes_24h: active?.ri ?? 0,
  };
}



// ---------------------------------------------------------------------------
// API keys (public developer access)
// ---------------------------------------------------------------------------

export async function createApiKeyRecord(
  env: Env,
  args: {
    name: string;
    plaintextKey: string;
    rateLimit: number;
    webhookUrl?: string | null;
    webhookSecret?: string | null;
    note?: string | null;
    enabled?: boolean;
  },
): Promise<ApiKeyRow> {
  const id = uuid();
  const now = nowSec();
  const prefix = args.plaintextKey.slice(0, 12);
  const key_hash = await sha256Hex(args.plaintextKey);
  const row: ApiKeyRow = {
    id,
    name: args.name,
    prefix,
    key_hash,
    created_at: now,
    last_used_at: null,
    rate_limit: args.rateLimit,
    enabled: args.enabled === false ? 0 : 1,
    webhook_url: args.webhookUrl ?? null,
    webhook_secret: args.webhookSecret ?? null,
    note: args.note ?? null,
  };
  await env.DB.prepare(
    `INSERT INTO api_keys (id, name, prefix, key_hash, created_at, last_used_at,
                           rate_limit, enabled, webhook_url, webhook_secret, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      row.id,
      row.name,
      row.prefix,
      row.key_hash,
      row.created_at,
      row.last_used_at,
      row.rate_limit,
      row.enabled,
      row.webhook_url,
      row.webhook_secret,
      row.note,
    )
    .run();
  return row;
}

export async function listApiKeys(env: Env): Promise<ApiKeyRow[]> {
  const r = await env.DB.prepare(
    `SELECT * FROM api_keys ORDER BY created_at DESC`,
  ).all<ApiKeyRow>();
  return r.results ?? [];
}

export async function getApiKeyById(env: Env, id: string): Promise<ApiKeyRow | null> {
  const r = await env.DB.prepare(`SELECT * FROM api_keys WHERE id = ?`)
    .bind(id)
    .first<ApiKeyRow>();
  return r ?? null;
}

export async function getApiKeyByPlaintext(
  env: Env,
  plaintext: string,
): Promise<ApiKeyRow | null> {
  const hash = await sha256Hex(plaintext);
  const r = await env.DB.prepare(
    `SELECT * FROM api_keys WHERE key_hash = ?`,
  )
    .bind(hash)
    .first<ApiKeyRow>();
  return r ?? null;
}

export async function updateApiKey(
  env: Env,
  id: string,
  fields: {
    name?: string;
    rate_limit?: number;
    enabled?: boolean;
    webhook_url?: string | null;
    webhook_secret?: string | null;
    note?: string | null;
  },
): Promise<void> {
  const sets: string[] = [];
  const binds: unknown[] = [];
  if (fields.name !== undefined) { sets.push("name = ?"); binds.push(fields.name); }
  if (fields.rate_limit !== undefined) { sets.push("rate_limit = ?"); binds.push(fields.rate_limit); }
  if (fields.enabled !== undefined) { sets.push("enabled = ?"); binds.push(fields.enabled ? 1 : 0); }
  if (fields.webhook_url !== undefined) { sets.push("webhook_url = ?"); binds.push(fields.webhook_url); }
  if (fields.webhook_secret !== undefined) { sets.push("webhook_secret = ?"); binds.push(fields.webhook_secret); }
  if (fields.note !== undefined) { sets.push("note = ?"); binds.push(fields.note); }
  if (!sets.length) return;
  binds.push(id);
  await env.DB.prepare(`UPDATE api_keys SET ${sets.join(", ")} WHERE id = ?`)
    .bind(...binds)
    .run();
}

export async function deleteApiKey(env: Env, id: string): Promise<void> {
  await env.DB.prepare(`DELETE FROM api_keys WHERE id = ?`).bind(id).run();
  // Inboxes created by that key keep working until they expire; we just null
  // out the ownership pointer so future API requests cannot manage them.
  await env.DB.prepare(`UPDATE inboxes SET api_key_id = NULL WHERE api_key_id = ?`)
    .bind(id)
    .run();
}

export async function touchApiKey(env: Env, id: string): Promise<void> {
  await env.DB.prepare(
    `UPDATE api_keys SET last_used_at = ? WHERE id = ?`,
  )
    .bind(nowSec(), id)
    .run();
}

// Variant of createInbox that records ownership by an API key.
export async function createInboxOwnedByApiKey(
  env: Env,
  address: string,
  ttlSeconds: number,
  apiKeyId: string,
): Promise<InboxRow> {
  const now = nowSec();
  const token = generateToken();
  await env.DB.prepare(
    `INSERT INTO inboxes (address, token, created_at, expires_at, last_seen_at, api_key_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(address, token, now, now + ttlSeconds, now, apiKeyId)
    .run();
  await env.DB.prepare(
    `UPDATE stats SET value = value + 1 WHERE key = 'total_inboxes'`,
  ).run();
  return { address, token, created_at: now, expires_at: now + ttlSeconds, last_seen_at: now };
}

export async function isInboxOwnedByApiKey(
  env: Env,
  address: string,
  apiKeyId: string,
): Promise<boolean> {
  const r = await env.DB.prepare(
    `SELECT 1 FROM inboxes WHERE address = ? AND api_key_id = ?`,
  )
    .bind(address.toLowerCase(), apiKeyId)
    .first();
  return !!r;
}

export async function listInboxesForApiKey(
  env: Env,
  apiKeyId: string,
  limit = 100,
): Promise<InboxRow[]> {
  const r = await env.DB.prepare(
    `SELECT address, token, created_at, expires_at, last_seen_at
       FROM inboxes WHERE api_key_id = ?
      ORDER BY created_at DESC LIMIT ?`,
  )
    .bind(apiKeyId, limit)
    .all<InboxRow>();
  return r.results ?? [];
}

export async function listWebhookKeysForAddress(
  env: Env,
  address: string,
): Promise<{ webhook_url: string; webhook_secret: string | null }[]> {
  // Find every API key whose webhook should fire for this inbox: either it
  // owns the inbox, or it has a global webhook (no inbox association needed -
  // not implemented here, but easy to extend).
  const r = await env.DB.prepare(
    `SELECT k.webhook_url, k.webhook_secret
       FROM api_keys k
       JOIN inboxes  i ON i.api_key_id = k.id
      WHERE i.address = ?
        AND k.enabled = 1
        AND k.webhook_url IS NOT NULL
        AND k.webhook_url <> ''`,
  )
    .bind(address.toLowerCase())
    .all<{ webhook_url: string; webhook_secret: string | null }>();
  return r.results ?? [];
}
