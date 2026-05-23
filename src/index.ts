// Top-level Worker entry. Routes:
//   - HTTP fetch -> /api/* handled by handleApi(); everything else -> static assets
//   - email      -> handleIncomingEmail() (Cloudflare Email Routing)
//   - scheduled  -> cleanupExpired() (cron)

import type { Env } from "./types";
import { handleApi } from "./api";
import { handleIncomingEmail } from "./email";
import { cleanupExpired } from "./db";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Health check
    if (url.pathname === "/healthz") {
      return new Response("ok", { headers: { "content-type": "text/plain" } });
    }

    if (url.pathname.startsWith("/api/")) {
      const res = await handleApi(request, env, ctx, url);
      return withSecurityHeaders(res);
    }

    // Everything else -> static assets bundled with the Worker
    const res = await env.ASSETS.fetch(request);
    return withSecurityHeaders(res);
  },

  async email(message: ForwardableEmailMessage, env: Env, ctx: ExecutionContext): Promise<void> {
    await handleIncomingEmail(message, env, ctx);
  },

  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      cleanupExpired(env).then((res) =>
        console.log(`cleanup: removed ${res.messages} messages, ${res.inboxes} inboxes`),
      ),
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
