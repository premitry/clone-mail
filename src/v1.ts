// Public /v1 API for developer integrations. Authenticated via API key
// (Authorization: Bearer enk_live_*). Rate limited via KV per key.
//
//   POST   /v1/inboxes                       - create inbox
//   GET    /v1/inboxes                       - list inboxes for this key
//   GET    /v1/inboxes/{address}             - inbox details
//   DELETE /v1/inboxes/{address}             - delete inbox + messages
//   GET    /v1/inboxes/{address}/messages    - list messages
//   GET    /v1/messages/{id}                 - message details (caller-scoped)
//   DELETE /v1/messages/{id}                 - delete a single message

import type { Env, MessageRow } from "./types";
import {
  createInboxOwnedByApiKey,
  deleteInbox,
  deleteMessage,
  getApiKeyByPlaintext,
  getInboxByAddress,
  getMessage,
  isInboxOwnedByApiKey,
  listEnabledDomainNames,
  listInboxesForApiKey,
  listMessages,
  touchApiKey,
} from "./db";
import {
  buildAddress,
  errorResponse,
  extractBearerToken,
  generateLocalPart,
  isValidLocalPart,
  jsonResponse,
  nowSec,
} from "./utils";

export async function handleV1(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  url: URL,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: corsHeaders(),
    });
  }

  // Authenticate.
  const apiKeyPlaintext = extractBearerToken(request);
  if (!apiKeyPlaintext) {
    return cors(errorResponse(401, "missing_api_key", "Missing API key. Send Authorization: Bearer <key>."));
  }
  const apiKey = await getApiKeyByPlaintext(env, apiKeyPlaintext);
  if (!apiKey || !apiKey.enabled) {
    return cors(errorResponse(401, "invalid_api_key", "Invalid or disabled API key"));
  }

  // Rate limit (per-key, per-minute window in KV).
  const limited = await rateLimit(env, apiKey.id, apiKey.rate_limit);
  if (limited) {
    return cors(
      jsonResponse(
        { ok: false, error: { code: "rate_limited", message: "Too many requests" } },
        { status: 429, headers: { "retry-after": String(limited.retryAfterSec) } },
      ),
    );
  }

  // Track usage (best-effort).
  ctx.waitUntil(touchApiKey(env, apiKey.id));

  try {
    if (path === "/v1/inboxes" && method === "POST") {
      return cors(await postInbox(request, env, apiKey.id));
    }
    if (path === "/v1/inboxes" && method === "GET") {
      const rows = await listInboxesForApiKey(env, apiKey.id);
      return cors(
        jsonResponse({
          ok: true,
          inboxes: rows.map((i) => ({
            address: i.address,
            inbox_token: i.token,
            created_at: i.created_at,
            expires_at: i.expires_at,
          })),
        }),
      );
    }

    let m = path.match(/^\/v1\/inboxes\/([^/]+)$/);
    if (m && method === "GET") {
      return cors(await getInboxRoute(env, apiKey.id, decodeURIComponent(m[1])));
    }
    if (m && method === "DELETE") {
      return cors(await deleteInboxRoute(env, apiKey.id, decodeURIComponent(m[1])));
    }

    m = path.match(/^\/v1\/inboxes\/([^/]+)\/messages$/);
    if (m && method === "GET") {
      return cors(await listMessagesRoute(env, apiKey.id, decodeURIComponent(m[1])));
    }

    m = path.match(/^\/v1\/messages\/([a-zA-Z0-9-]+)$/);
    if (m && method === "GET") {
      return cors(await getMessageRoute(env, apiKey.id, m[1]));
    }
    if (m && method === "DELETE") {
      return cors(await deleteMessageRoute(env, apiKey.id, m[1]));
    }

    return cors(errorResponse(404, "not_found", "Unknown v1 endpoint"));
  } catch (err) {
    console.error("v1 error:", err);
    return cors(errorResponse(500, "internal_error", "Internal server error"));
  }
}

// ---------------------------------------------------------------------------
// handlers
// ---------------------------------------------------------------------------

async function postInbox(request: Request, env: Env, apiKeyId: string): Promise<Response> {
  type Body = { local?: string; domain?: string; ttl_hours?: number };
  let body: Body = {};
  try {
    body = (await request.json()) as Body;
  } catch {/* allow empty */}

  const supported = await listEnabledDomainNames(env);
  if (!supported.length) {
    return errorResponse(503, "no_domain", "No domain is enabled");
  }
  const domain = (body.domain || supported[0]).toLowerCase();
  if (!supported.includes(domain)) {
    return errorResponse(400, "bad_domain", `Domain not supported: ${domain}`);
  }

  let local = (body.local || "").trim().toLowerCase();
  if (local) {
    if (!isValidLocalPart(local)) {
      return errorResponse(400, "bad_local", "Invalid local part");
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const candidate = generateLocalPart();
      const exists = await env.DB.prepare(`SELECT 1 FROM inboxes WHERE address = ?`)
        .bind(buildAddress(candidate, domain))
        .first();
      if (!exists) { local = candidate; break; }
    }
    if (!local) local = generateLocalPart();
  }

  const address = buildAddress(local, domain);
  const exists = await env.DB.prepare(`SELECT 1 FROM inboxes WHERE address = ?`)
    .bind(address)
    .first();
  if (exists) {
    return errorResponse(409, "address_taken", "Address already exists");
  }

  // TTL clamp: at most 7 days, at least 1 hour, default = INBOX_TTL_HOURS.
  const defaultTtl = parseInt(env.INBOX_TTL_HOURS || "24", 10);
  const ttlHours = Math.max(1, Math.min(168, body.ttl_hours ?? defaultTtl));

  const inbox = await createInboxOwnedByApiKey(env, address, ttlHours * 3600, apiKeyId);
  return jsonResponse({
    ok: true,
    inbox: {
      address: inbox.address,
      inbox_token: inbox.token,
      created_at: inbox.created_at,
      expires_at: inbox.expires_at,
    },
  });
}

async function getInboxRoute(env: Env, apiKeyId: string, address: string): Promise<Response> {
  const owned = await isInboxOwnedByApiKey(env, address, apiKeyId);
  if (!owned) return errorResponse(404, "not_found", "Inbox not found for this API key");
  const inbox = await getInboxByAddress(env, address);
  if (!inbox) return errorResponse(404, "not_found", "Inbox not found");
  return jsonResponse({
    ok: true,
    inbox: {
      address: inbox.address,
      created_at: inbox.created_at,
      expires_at: inbox.expires_at,
      last_seen_at: inbox.last_seen_at,
    },
  });
}

async function deleteInboxRoute(env: Env, apiKeyId: string, address: string): Promise<Response> {
  const owned = await isInboxOwnedByApiKey(env, address, apiKeyId);
  if (!owned) return errorResponse(404, "not_found", "Inbox not found for this API key");
  await deleteInbox(env, address);
  return jsonResponse({ ok: true });
}

async function listMessagesRoute(env: Env, apiKeyId: string, address: string): Promise<Response> {
  const owned = await isInboxOwnedByApiKey(env, address, apiKeyId);
  if (!owned) return errorResponse(404, "not_found", "Inbox not found for this API key");
  const rows = await listMessages(env, address);
  return jsonResponse({
    ok: true,
    messages: rows.map(messageMeta),
  });
}

async function getMessageRoute(env: Env, apiKeyId: string, id: string): Promise<Response> {
  // We don't know the address up-front; fetch the message then verify the
  // inbox it belongs to was created by this API key.
  const row = await env.DB.prepare(`SELECT * FROM messages WHERE id = ?`)
    .bind(id)
    .first<MessageRow>();
  if (!row) return errorResponse(404, "not_found", "Message not found");
  const owned = await isInboxOwnedByApiKey(env, row.address, apiKeyId);
  if (!owned) return errorResponse(404, "not_found", "Message not found for this API key");
  return jsonResponse({ ok: true, message: messageFull(row) });
}

async function deleteMessageRoute(env: Env, apiKeyId: string, id: string): Promise<Response> {
  const row = await env.DB.prepare(`SELECT address FROM messages WHERE id = ?`)
    .bind(id)
    .first<{ address: string }>();
  if (!row) return errorResponse(404, "not_found", "Message not found");
  const owned = await isInboxOwnedByApiKey(env, row.address, apiKeyId);
  if (!owned) return errorResponse(404, "not_found", "Message not found for this API key");
  await deleteMessage(env, row.address, id);
  return jsonResponse({ ok: true });
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

async function rateLimit(env: Env, apiKeyId: string, perMinute: number): Promise<{ retryAfterSec: number } | null> {
  if (!perMinute || perMinute <= 0) return null;
  const minute = Math.floor(nowSec() / 60);
  const key = `rl:${apiKeyId}:${minute}`;
  let count = 0;
  try {
    const v = await env.KV.get(key);
    count = v ? parseInt(v, 10) : 0;
  } catch {/* KV not bound? treat as unlimited */}
  if (count >= perMinute) {
    return { retryAfterSec: 60 - (nowSec() % 60) };
  }
  // Not perfectly atomic, but good enough at low contention.
  try {
    await env.KV.put(key, String(count + 1), { expirationTtl: 70 });
  } catch {/* ignore */}
  return null;
}

function messageMeta(r: MessageRow) {
  return {
    id: r.id,
    inbox: r.address,
    from: { address: r.from_addr, name: r.from_name },
    subject: r.subject,
    preview: r.preview,
    received_at: r.received_at,
    expires_at: r.expires_at,
    has_attachments: !!r.attachments_json,
    size: r.raw_size,
  };
}

function messageFull(r: MessageRow) {
  let attachments: unknown[] = [];
  if (r.attachments_json) {
    try { attachments = JSON.parse(r.attachments_json); } catch {/* ignore */}
  }
  return {
    id: r.id,
    inbox: r.address,
    from: { address: r.from_addr, name: r.from_name },
    to: r.to_addr,
    subject: r.subject,
    text: r.text_body || "",
    html: r.html_body || "",
    received_at: r.received_at,
    expires_at: r.expires_at,
    size: r.raw_size,
    attachments,
  };
}

function corsHeaders(): Record<string, string> {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
    "access-control-allow-headers": "authorization,content-type",
    "access-control-max-age": "86400",
  };
}

function cors(res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(corsHeaders())) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
