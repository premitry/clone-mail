// JSON API used by the frontend. All inbox operations require a bearer
// token that was issued when the inbox was created.

import type { Env, MessageRow } from "./types";
import {
  createInbox,
  deleteInbox,
  deleteMessage,
  getInboxByToken,
  getMessage,
  getStats,
  listMessages,
  markMessageRead,
  refreshInbox,
} from "./db";
import {
  buildAddress,
  errorResponse,
  generateLocalPart,
  getSupportedDomains,
  isValidLocalPart,
  jsonResponse,
  nowSec,
} from "./utils";

export async function handleApi(
  request: Request,
  env: Env,
  _ctx: ExecutionContext,
  url: URL,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method.toUpperCase();

  // CORS preflight (same-origin by default; relaxed if needed)
  if (method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
        "access-control-allow-headers": "authorization,content-type",
        "access-control-max-age": "86400",
      },
    });
  }

  try {
    if (path === "/api/config" && method === "GET") {
      return jsonResponse({
        ok: true,
        site_name: env.SITE_NAME,
        domains: getSupportedDomains(env),
        inbox_ttl_hours: parseInt(env.INBOX_TTL_HOURS, 10),
        message_ttl_hours: parseInt(env.MESSAGE_TTL_HOURS, 10),
        max_messages: parseInt(env.MAX_MESSAGES_PER_INBOX, 10),
        default_lang: env.DEFAULT_LANG,
      });
    }

    if (path === "/api/inboxes" && method === "POST") {
      return await postInbox(request, env);
    }

    if (path === "/api/inbox" && method === "GET") {
      return await getInbox(request, env);
    }

    if (path === "/api/inbox/refresh" && method === "POST") {
      return await postInboxRefresh(request, env);
    }

    if (path === "/api/inbox" && method === "DELETE") {
      return await deleteInboxRoute(request, env);
    }

    if (path === "/api/messages" && method === "GET") {
      return await getMessages(request, env);
    }

    // /api/messages/:id
    let m = path.match(/^\/api\/messages\/([a-zA-Z0-9-]+)$/);
    if (m && method === "GET") {
      return await getMessageRoute(request, env, m[1]);
    }
    if (m && method === "DELETE") {
      return await deleteMessageRoute(request, env, m[1]);
    }

    if (path === "/api/stats" && method === "GET") {
      const s = await getStats(env);
      return jsonResponse({ ok: true, stats: s });
    }

    return errorResponse(404, "not_found", "Unknown API endpoint");
  } catch (err) {
    console.error("API error:", err);
    return errorResponse(500, "internal_error", "Internal server error");
  }
}

// -- handlers ----------------------------------------------------------------

async function postInbox(request: Request, env: Env): Promise<Response> {
  type Body = { local?: string; domain?: string };
  let body: Body = {};
  try {
    body = (await request.json()) as Body;
  } catch {
    /* empty body is fine */
  }

  const supported = getSupportedDomains(env);
  const domain = (body.domain || supported[0]).toLowerCase();
  if (!supported.includes(domain)) {
    return errorResponse(400, "bad_domain", "Domain is not supported");
  }

  let local = (body.local || "").trim().toLowerCase();
  if (local) {
    if (!isValidLocalPart(local)) {
      return errorResponse(400, "bad_local", "Invalid local part");
    }
  } else {
    // Try a few times to avoid the very rare collision.
    for (let i = 0; i < 5; i++) {
      const candidate = generateLocalPart();
      const addr = buildAddress(candidate, domain);
      const exists = await env.DB.prepare(`SELECT 1 FROM inboxes WHERE address = ?`)
        .bind(addr)
        .first();
      if (!exists) {
        local = candidate;
        break;
      }
    }
    if (!local) local = generateLocalPart();
  }

  const address = buildAddress(local, domain);

  const existing = await env.DB.prepare(`SELECT 1 FROM inboxes WHERE address = ?`)
    .bind(address)
    .first();
  if (existing) {
    return errorResponse(409, "address_taken", "This address is already claimed; try another");
  }

  const ttlSec = parseInt(env.INBOX_TTL_HOURS || "24", 10) * 3600;
  const inbox = await createInbox(env, address, ttlSec);
  return jsonResponse({
    ok: true,
    inbox: {
      address: inbox.address,
      token: inbox.token,
      created_at: inbox.created_at,
      expires_at: inbox.expires_at,
    },
  });
}

async function authedInbox(request: Request, env: Env) {
  const token = extractToken(request);
  if (!token) return { error: errorResponse(401, "missing_token", "Missing bearer token") };
  const inbox = await getInboxByToken(env, token);
  if (!inbox) return { error: errorResponse(401, "invalid_token", "Invalid or expired token") };
  if (inbox.expires_at <= nowSec()) {
    return { error: errorResponse(410, "inbox_expired", "Inbox has expired") };
  }
  return { inbox };
}

async function getInbox(request: Request, env: Env): Promise<Response> {
  const { inbox, error } = await authedInbox(request, env);
  if (error) return error;
  return jsonResponse({
    ok: true,
    inbox: {
      address: inbox!.address,
      created_at: inbox!.created_at,
      expires_at: inbox!.expires_at,
      last_seen_at: inbox!.last_seen_at,
    },
  });
}

async function postInboxRefresh(request: Request, env: Env): Promise<Response> {
  const { inbox, error } = await authedInbox(request, env);
  if (error) return error;
  const ttlSec = parseInt(env.INBOX_TTL_HOURS || "24", 10) * 3600;
  await refreshInbox(env, inbox!.address, ttlSec);
  const updated = await getInboxByToken(env, inbox!.token);
  return jsonResponse({
    ok: true,
    inbox: {
      address: updated!.address,
      created_at: updated!.created_at,
      expires_at: updated!.expires_at,
      last_seen_at: updated!.last_seen_at,
    },
  });
}

async function deleteInboxRoute(request: Request, env: Env): Promise<Response> {
  const { inbox, error } = await authedInbox(request, env);
  if (error) return error;
  await deleteInbox(env, inbox!.address);
  return jsonResponse({ ok: true });
}

async function getMessages(request: Request, env: Env): Promise<Response> {
  const { inbox, error } = await authedInbox(request, env);
  if (error) return error;
  const rows = await listMessages(env, inbox!.address);
  return jsonResponse({
    ok: true,
    messages: rows.map((r) => publicMessageMeta(r)),
  });
}

async function getMessageRoute(request: Request, env: Env, id: string): Promise<Response> {
  const { inbox, error } = await authedInbox(request, env);
  if (error) return error;
  const row = await getMessage(env, inbox!.address, id);
  if (!row) return errorResponse(404, "not_found", "Message not found");
  await markMessageRead(env, inbox!.address, id);
  return jsonResponse({
    ok: true,
    message: publicMessageFull(row),
  });
}

async function deleteMessageRoute(request: Request, env: Env, id: string): Promise<Response> {
  const { inbox, error } = await authedInbox(request, env);
  if (error) return error;
  await deleteMessage(env, inbox!.address, id);
  return jsonResponse({ ok: true });
}

// -- shaping helpers ---------------------------------------------------------

function publicMessageMeta(r: MessageRow) {
  return {
    id: r.id,
    from: { address: r.from_addr, name: r.from_name },
    subject: r.subject,
    preview: r.preview,
    received_at: r.received_at,
    expires_at: r.expires_at,
    read: r.read_at != null,
    has_attachments: !!r.attachments_json,
    size: r.raw_size,
  };
}

function publicMessageFull(r: MessageRow) {
  let attachments: unknown[] = [];
  if (r.attachments_json) {
    try {
      attachments = JSON.parse(r.attachments_json);
    } catch {
      attachments = [];
    }
  }
  return {
    id: r.id,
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

function extractToken(request: Request): string | null {
  const auth = request.headers.get("authorization") || "";
  const m = auth.match(/^Bearer\s+([A-Za-z0-9_.\-]+)$/i);
  if (m) return m[1];
  // Allow ?token= for convenience (e.g. SSE)
  const url = new URL(request.url);
  const t = url.searchParams.get("token");
  return t || null;
}
