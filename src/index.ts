// Top-level Worker entry. Routes:
//   - HTTP fetch -> /api/admin/* -> handleAdmin
//                -> /api/*       -> handleApi
//                -> /admin       -> /admin.html (asset)
//                -> everything else -> static assets
//   - email      -> handleIncomingEmail() (Cloudflare Email Routing)
//   - scheduled  -> cleanupExpired() (cron)

import type { Env } from "./types";
import { handleApi } from "./api";
import { handleAdmin } from "./admin";
import { handleV1 } from "./v1";
import { handleIncomingEmail } from "./email";
import { cleanupExpired, seedDomainsFromEnv } from "./db";
import { getSupportedDomains } from "./utils";

// Per-isolate flag so we only seed once per cold start.
let domainsSeeded = false;

async function ensureDomainsSeeded(env: Env): Promise<void> {
  if (domainsSeeded) return;
  domainsSeeded = true;
  try {
    await seedDomainsFromEnv(env, getSupportedDomains(env));
  } catch (e) {
    // Don't crash the request if seeding fails (e.g. table not yet migrated).
    console.warn("seedDomainsFromEnv failed:", e);
    domainsSeeded = false;
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Health check
    if (url.pathname === "/healthz") {
      return new Response("ok", { headers: { "content-type": "text/plain" } });
    }

    if (url.pathname.startsWith("/api/admin/")) {
      ctx.waitUntil(ensureDomainsSeeded(env));
      const res = await handleAdmin(request, env, ctx, url);
      return withSecurityHeaders(res);
    }

    if (url.pathname.startsWith("/v1/")) {
      ctx.waitUntil(ensureDomainsSeeded(env));
      const res = await handleV1(request, env, ctx, url);
      return withSecurityHeaders(res);
    }

    if (url.pathname.startsWith("/api/")) {
      ctx.waitUntil(ensureDomainsSeeded(env));
      const res = await handleApi(request, env, ctx, url);
      return withSecurityHeaders(res);
    }

    // Pretty admin URL: /admin and /admin/ both serve the admin SPA.
    if (url.pathname === "/admin" || url.pathname === "/admin/") {
      const adminUrl = new URL(request.url);
      adminUrl.pathname = "/admin.html";
      const res = await env.ASSETS.fetch(new Request(adminUrl, request));
      return withSecurityHeaders(res);
    }

    // Pretty docs URL: /docs and /docs/ -> /docs.html
    if (url.pathname === "/docs" || url.pathname === "/docs/") {
      const docsUrl = new URL(request.url);
      docsUrl.pathname = "/docs.html";
      const res = await env.ASSETS.fetch(new Request(docsUrl, request));
      return withSecurityHeaders(res);
    }

    // Everything else -> static assets bundled with the Worker
    const res = await env.ASSETS.fetch(request);
    return withSecurityHeaders(res);
  },

  async email(message: ForwardableEmailMessage, env: Env, ctx: ExecutionContext): Promise<void> {
    await ensureDomainsSeeded(env);
    await handleIncomingEmail(message, env, ctx);
  },

  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      (async () => {
        await ensureDomainsSeeded(env);
        const res = await cleanupExpired(env);
        console.log(`cleanup: removed ${res.messages} messages, ${res.inboxes} inboxes`);
      })(),
    );
  },
};

function withSecurityHeaders(res: Response): Response {
  // Don't mutate immutable responses (e.g. from ASSETS) in place.
  const headers = new Headers(res.headers);
  if (!headers.has("x-content-type-options")) headers.set("x-content-type-options", "nosniff");
  if (!headers.has("referrer-policy")) headers.set("referrer-policy", "strict-origin-when-cross-origin");
  if (!headers.has("x-frame-options")) headers.set("x-frame-options", "SAMEORIGIN");
  if (!headers.has("permissions-policy")) headers.set("permissions-policy", "geolocation=(), microphone=(), camera=()");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
