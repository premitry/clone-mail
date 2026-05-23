// Utility helpers: random ids, address generation, HTML sanitisation.

const ADJECTIVES = [
  "swift", "calm", "brave", "lucky", "happy", "bright", "silent", "cosmic",
  "neon", "shiny", "frost", "ember", "pixel", "lunar", "sunny", "cyber",
  "rapid", "mellow", "gentle", "fancy", "noble", "cloudy", "stormy", "tidal",
  "rusty", "vivid", "amber", "ruby", "ivory", "indigo"
];

const NOUNS = [
  "tiger", "panda", "falcon", "otter", "phoenix", "wolf", "raven", "lynx",
  "dolphin", "comet", "ember", "willow", "cedar", "harbor", "summit", "river",
  "meadow", "canyon", "forest", "ocean", "ridge", "valley", "saber", "blaze",
  "ember", "dune", "glade", "haven", "isle", "dawn"
];

const SAFE_CHARS = "abcdefghjkmnpqrstuvwxyz23456789"; // unambiguous, lowercase

export function randomChoice<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randomString(len: number, alphabet = SAFE_CHARS): string {
  let out = "";
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < len; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function generateLocalPart(): string {
  return `${randomChoice(ADJECTIVES)}.${randomChoice(NOUNS)}.${randomString(4)}`;
}

export function generateToken(): string {
  return randomString(40, "abcdefghijklmnopqrstuvwxyz0123456789");
}

export function uuid(): string {
  // crypto.randomUUID is available in Workers runtime
  return crypto.randomUUID();
}

const LOCAL_PART_RE = /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/i;

export function isValidLocalPart(s: string): boolean {
  if (!s || s.length > 64) return false;
  if (s.includes("..")) return false;
  return LOCAL_PART_RE.test(s);
}

export function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

export function buildAddress(local: string, domain: string): string {
  return `${local.toLowerCase()}@${domain.toLowerCase()}`;
}

export function parseAddress(addr: string): { local: string; domain: string } | null {
  const at = addr.indexOf("@");
  if (at < 1 || at === addr.length - 1) return null;
  return {
    local: addr.slice(0, at).toLowerCase(),
    domain: addr.slice(at + 1).toLowerCase(),
  };
}

export function makePreview(text: string | null | undefined, max = 140): string {
  if (!text) return "";
  const collapsed = text.replace(/\s+/g, " ").trim();
  return collapsed.length > max ? collapsed.slice(0, max - 1) + "…" : collapsed;
}

// Very conservative HTML sanitiser for displaying email bodies.
// Strips <script>, <style>, <iframe>, on*= handlers, javascript: urls.
// We additionally render the result inside a sandboxed iframe in the UI.
export function sanitizeHtml(html: string): string {
  if (!html) return "";
  let out = html;
  out = out.replace(/<\?[\s\S]*?\?>/g, "");
  out = out.replace(/<!--[\s\S]*?-->/g, "");
  out = out.replace(/<\s*(script|style|iframe|object|embed|link|meta|base|form)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
  out = out.replace(/<\s*(script|style|iframe|object|embed|link|meta|base|form)\b[^>]*\/?>/gi, "");
  out = out.replace(/\son[a-z]+\s*=\s*"(?:[^"\\]|\\.)*"/gi, "");
  out = out.replace(/\son[a-z]+\s*=\s*'(?:[^'\\]|\\.)*'/gi, "");
  out = out.replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "");
  out = out.replace(/(href|src|action|formaction)\s*=\s*"(\s*javascript:[^"]*)"/gi, '$1="#"');
  out = out.replace(/(href|src|action|formaction)\s*=\s*'(\s*javascript:[^']*)'/gi, "$1='#'");
  return out;
}

export function jsonResponse(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...(init.headers ?? {}),
    },
  });
}

export function errorResponse(status: number, code: string, message: string): Response {
  return jsonResponse({ ok: false, error: { code, message } }, { status });
}

export function getSupportedDomains(env: { SUPPORTED_DOMAINS: string; DOMAIN: string }): string[] {
  const list = (env.SUPPORTED_DOMAINS || env.DOMAIN || "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  return list.length ? list : [env.DOMAIN.toLowerCase()];
}

// Constant-time string comparison for tokens.
export function timingSafeEqualString(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

const DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

export function isValidDomain(s: string): boolean {
  if (!s) return false;
  return DOMAIN_RE.test(s);
}

export function extractBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization") || "";
  const m = auth.match(/^Bearer\s+([A-Za-z0-9_.\-]+)$/i);
  if (m) return m[1];
  const url = new URL(request.url);
  return url.searchParams.get("token");
}

// SHA-256 hex digest. Used to store API key fingerprints in D1 instead of
// plaintext, so a database leak does not expose live credentials.
export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const buf = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(buf);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

// Generate an opaque public API key with a recognisable prefix so users can
// identify it at a glance.
export function generateApiKey(): string {
  // 32 random alphanumeric chars after the prefix.
  return `enk_live_${randomString(32, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")}`;
}

// HMAC-SHA256 hex (used to sign webhook payloads).
export async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  const bytes = new Uint8Array(sig);
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}
