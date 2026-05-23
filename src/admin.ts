// Admin endpoints. All routes here are gated by ADMIN_TOKEN bearer auth.
//
//   POST   /api/admin/login            - validate token (used by UI)
//   GET    /api/admin/me               - returns { ok: true } if token valid
//   GET    /api/admin/stats            - rich stats incl. per-domain
//   GET    /api/admin/domains          - list all domains
//   POST   /api/admin/domains          - { domain, note?, enabled? }
//   PATCH  /api/admin/domains/:domain  - { enabled?, note? }
//   DELETE /api/admin/domains/:domain  - ?cascade=1 to also wipe inboxes/messages
//   GET    /api/admin/inboxes          - ?q=&domain=&limit=&offset=
//   DELETE /api/admin/inboxes/:address - force delete an inbox
//   POST   /api/admin/cleanup          - run expired-row cleanup now

import type { Env } from "./types";
import {
  addDomain,
  cleanupExpired,
  countInboxesForDomain,
  deleteDomain,
  deleteInbox,
  getDomain,
  getStatsRich,
  listDomains,
  listInboxesAdmin,
  updateDomain,
} from "./db";
import {
  errorResponse,
  extractBearerToken,
  isValidDomain,
  jsonResponse,
  timingSafeEqualString,
} from "./utils";

export async function handleAdmin(
  request: Request,
  env: Env,
  _ctx: ExecutionContext,
  url: URL,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
        "access-control-allow-headers": "authorization,content-type",
        "access-control-max-age": "86400",
      },
    });
  }

  // Login is the only endpoint that "authenticates" - it just confirms the
  // token. Frontend stores it locally afterwards.
  if (path === "/api/admin/login" && method === "POST") {
    return await login(request, env);
  }

  // All other routes require a valid admin token.
  const guard = requireAdmin(request, env);
  if (guard) return guard;

  try {
    if (path === "/api/admin/me" && method === "GET") {
      return jsonResponse({ ok: true });
    }

    if (path === "/api/admin/stats" && method === "GET") {
      const stats = await getStatsRich(env);
      return jsonResponse({ ok: true, stats });
    }

    if (path === "/api/admin/domains" && method === "GET") {
      const rows = await listDomains(env);
      return jsonResponse({ ok: true, domains: rows });
    }
    if (path === "/api/admin/domains" && method === "POST") {
      return await postDomain(request, env);
    }
    let m = path.match(/^\/api\/admin\/domains\/([a-zA-Z0-9.\-]+)$/);
    if (m && method === "PATCH") {
      return await patchDomain(request, env, m[1]);
    }
    if (m && method === "DELETE") {
      return await deleteDomainRoute(request, env, m[1], url);
    }

    if (path === "/api/admin/inboxes" && method === "GET") {
      const q = url.searchParams.get("q") ?? undefined;
      const domain = url.searchParams.get("domain") ?? undefined;
      const limit = parseInt(url.searchParams.get("limit") || "50", 10);
      const offset = parseInt(url.searchParams.get("offset") || "0", 10);
      const result = await listInboxesAdmin(env, { q, domain, limit, offset });
      return jsonResponse({
        ok: true,
        total: result.total,
        limit,
        offset,
        // Strip token from response - admin doesn't need it.
        inboxes: result.rows.map(({ token: _t, ...rest }) => rest),
      });
    }

    m = path.match(/^\/api\/admin\/inboxes\/([^/]+)$/);
    if (m && method === "DELETE") {
      const address = decodeURIComponent(m[1]);
      await deleteInbox(env, address);
      return jsonResponse({ ok: true });
    }

    if (path === "/api/admin/cleanup" && method === "POST") {
      const res = await cleanupExpired(env);
      return jsonResponse({ ok: true, ...res });
    }

    return errorResponse(404, "not_found", "Unknown admin endpoint");
  } catch (err) {
    console.error("Admin error:", err);
    return errorResponse(500, "internal_error", "Internal server error");
  }
}

// -- auth --------------------------------------------------------------------

function requireAdmin(request: Request, env: Env): Response | null {
  if (!env.ADMIN_TOKEN) {
    return errorResponse(503, "admin_disabled", "ADMIN_TOKEN is not configured. Run `wrangler secret put ADMIN_TOKEN`.");
  }
  const token = extractBearerToken(request);
  if (!token || !timingSafeEqualString(token, env.ADMIN_TOKEN)) {
    return errorResponse(401, "unauthorized", "Invalid admin token");
  }
  return null;
}

async function login(request: Request, env: Env): Promise<Response> {
  if (!env.ADMIN_TOKEN) {
    return errorResponse(503, "admin_disabled", "ADMIN_TOKEN is not configured");
  }
  let body: { token?: string } = {};
  try {
    body = (await request.json()) as { token?: string };
  } catch {
    /* ignore */
  }
  const provided = body.token || extractBearerToken(request) || "";
  if (!provided || !timingSafeEqualString(provided, env.ADMIN_TOKEN)) {
    // Tiny throttle: a deliberate constant delay to slow down brute force
    // attempts. 200ms keeps real users responsive.
    await new Promise((r) => setTimeout(r, 200));
    return errorResponse(401, "invalid_token", "Invalid admin token");
  }
  return jsonResponse({ ok: true });
}

// -- domain handlers ---------------------------------------------------------

async function postDomain(request: Request, env: Env): Promise<Response> {
  type Body = { domain?: string; note?: string; enabled?: boolean };
  let body: Body = {};
  try {
    body = (await request.json()) as Body;
  } catch {
    /* ignore */
  }
  const domain = (body.domain || "").trim().toLowerCase();
  if (!isValidDomain(domain)) {
    return errorResponse(400, "bad_domain", "Invalid domain format");
  }
  const existing = await getDomain(env, domain);
  if (existing) {
    return errorResponse(409, "domain_exists", "Domain already registered");
  }
  const row = await addDomain(env, domain, body.note ?? null, body.enabled !== false);
  return jsonResponse({ ok: true, domain: row });
}

async function patchDomain(request: Request, env: Env, domain: string): Promise<Response> {
  const existing = await getDomain(env, domain);
  if (!existing) return errorResponse(404, "not_found", "Domain not found");

  type Body = { enabled?: boolean; note?: string | null };
  let body: Body = {};
  try {
    body = (await request.json()) as Body;
  } catch {
    /* ignore */
  }
  await updateDomain(env, domain, body);
  const updated = await getDomain(env, domain);
  return jsonResponse({ ok: true, domain: updated });
}

async function deleteDomainRoute(
  _request: Request,
  env: Env,
  domain: string,
  url: URL,
): Promise<Response> {
  const existing = await getDomain(env, domain);
  if (!existing) return errorResponse(404, "not_found", "Domain not found");

  const cascade = url.searchParams.get("cascade") === "1";
  if (!cascade) {
    const inboxCount = await countInboxesForDomain(env, domain);
    if (inboxCount > 0) {
      return errorResponse(
        409,
        "domain_in_use",
        `Domain still has ${inboxCount} inbox(es). Pass ?cascade=1 to delete them too.`,
      );
    }
  }
  const result = await deleteDomain(env, domain, { cascade });
  return jsonResponse({ ok: true, ...result });
}
