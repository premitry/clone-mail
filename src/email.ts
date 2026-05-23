// Email Routing handler: receives ForwardableEmailMessage from Cloudflare,
// parses it with postal-mime, persists to D1.

import PostalMime from "postal-mime";
import type { Env, AttachmentMeta, MessageRow } from "./types";
import {
  getInboxByAddress,
  insertMessage,
  trimInboxToCap,
} from "./db";
import {
  getSupportedDomains,
  makePreview,
  nowSec,
  parseAddress,
  sanitizeHtml,
  uuid,
} from "./utils";

export async function handleIncomingEmail(
  message: ForwardableEmailMessage,
  env: Env,
  ctx: ExecutionContext,
): Promise<void> {
  const recipient = (message.to || "").toLowerCase().trim();
  const parsed = parseAddress(recipient);

  if (!parsed) {
    message.setReject("Invalid recipient");
    return;
  }

  const supported = getSupportedDomains(env);
  if (!supported.includes(parsed.domain)) {
    message.setReject("Domain not handled by this address");
    return;
  }

  // Only accept mail for inboxes that the user has actually generated.
  // This prevents the database from being filled by random spam to
  // never-claimed addresses.
  const inbox = await getInboxByAddress(env, recipient);
  if (!inbox) {
    message.setReject("Mailbox does not exist");
    return;
  }

  // Read raw RFC822 message.
  const maxSize = parseInt(env.MAX_MESSAGE_SIZE_BYTES || "1048576", 10);
  const raw = await readStreamLimited(message.raw, maxSize + 1);
  if (raw.byteLength > maxSize) {
    message.setReject("Message too large");
    return;
  }

  let parsedMail;
  try {
    parsedMail = await PostalMime.parse(raw);
  } catch (err) {
    console.error("Failed to parse email:", err);
    message.setReject("Could not parse message");
    return;
  }

  const fromAddr =
    parsedMail.from?.address?.toLowerCase() || message.from || "unknown@unknown";
  const fromName = parsedMail.from?.name || null;
  const subject = parsedMail.subject || null;
  const text = parsedMail.text || "";
  const html = parsedMail.html ? sanitizeHtml(parsedMail.html) : "";

  const attachments: AttachmentMeta[] = (parsedMail.attachments || []).map((a) => ({
    filename: a.filename || "attachment",
    mimeType: a.mimeType || "application/octet-stream",
    size: a.content?.byteLength ?? 0,
  }));

  const now = nowSec();
  const ttlSec = parseInt(env.MESSAGE_TTL_HOURS || "24", 10) * 3600;

  const row: MessageRow = {
    id: uuid(),
    address: recipient,
    from_addr: fromAddr,
    from_name: fromName,
    to_addr: recipient,
    subject,
    preview: makePreview(text || stripTags(html)),
    text_body: text,
    html_body: html,
    raw_size: raw.byteLength,
    received_at: now,
    expires_at: now + ttlSec,
    read_at: null,
    attachments_json: attachments.length ? JSON.stringify(attachments) : null,
  };

  await insertMessage(env, row);

  const cap = parseInt(env.MAX_MESSAGES_PER_INBOX || "50", 10);
  ctx.waitUntil(trimInboxToCap(env, recipient, cap));
}

async function readStreamLimited(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      chunks.push(value);
      if (total > limit) break;
    }
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ");
}
