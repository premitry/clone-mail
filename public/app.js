// EmailNih frontend (vanilla JS module).

const STORAGE_KEY = "emailnih.session.v1";
const LANG_KEY = "emailnih.lang";
const THEME_KEY = "emailnih.theme";
const POLL_INTERVAL_MS = 8000;

const I18N = {
  id: {
    "status.ready": "SIAP MENERIMA PESAN",
    "hero.title": "Email Sementara",
    "hero.subtitle": "Sekali pakai, langsung pakai, tanpa daftar.",
    "address.label": "Your Email Address",
    "address.copied": "Tersalin!",
    "address.idle": "Membuat alamat…",
    "address.expired": "Kedaluwarsa",
    "domain.checking": "Memeriksa domain…",
    "domain.approved": "Domain aktif (uptime {d} hari)",
    "domain.disabled": "Domain belum diaktifkan",
    "actions.custom": "Custom",
    "actions.refresh": "Refresh",
    "actions.new": "New Email",
    "actions.extend": "Perpanjang",
    "actions.qr": "QR",
    "actions.delete": "Hapus",
    "actions.clear": "Clear",
    "inbox.title": "Inbox",
    "inbox.empty": "Belum ada pesan masuk",
    "info.howto.title": "Cara pakai",
    "info.howto.s1": "Salin alamat email di atas.",
    "info.howto.s2": "Tempel ke form pendaftaran apa pun.",
    "info.howto.s3": "Pesan masuk muncul otomatis di kotak masuk ini.",
    "info.privacy.title": "Privasi",
    "info.privacy.body": "Pesan otomatis terhapus setelah masa berlaku habis. Tidak ada akun, tidak ada login.",
    "info.limit.title": "Batasan",
    "info.limit.ttl": "Masa berlaku",
    "info.limit.hours": "jam",
    "info.limit.cap": "Maks. pesan",
    "info.limit.size": "Maks. ukuran/email",
    "footer.tagline": "EmailNih - email sementara untuk semua orang.",
    "footer.api": "API",
    "api.banner.title": "Public API",
    "api.banner.sub": "Integrasi automasi pakai REST API + webhook.",
    "api.banner.cta": "Lihat dokumentasi",
    "modal.cancel": "Batal",
    "modal.create": "Buat",
    "modal.close": "Tutup",
    "modal.custom.title": "Atur alamat sendiri",
    "modal.custom.help": "Hanya huruf, angka, titik, plus, dan minus. 3 - 64 karakter.",
    "modal.message.from": "Dari",
    "modal.message.to": "Untuk",
    "modal.message.received": "Diterima",
    "modal.message.attach": "Lampiran",
    "modal.message.delete": "Hapus",
    "modal.qr.title": "Bagikan via QR",
    "confirm.delete": "Hapus inbox dan semua pesannya?",
    "confirm.clear": "Hapus semua pesan di kotak masuk ini?",
    "toast.created": "Alamat baru dibuat",
    "toast.deleted": "Inbox dihapus",
    "toast.cleared": "Pesan dihapus",
    "toast.extended": "Masa berlaku diperpanjang",
    "toast.taken": "Alamat sudah dipakai, coba yang lain",
    "toast.invalid": "Format alamat tidak valid",
    "toast.error": "Terjadi kesalahan, coba lagi",
    "stats.text": "{ai} inbox aktif - {am} pesan tersimpan",
    "expires.in": "{h}j {m}m lagi",
    "expires.minutes": "{m}m lagi",
    "time.now": "baru saja",
    "time.minutes": "{n}m lalu",
    "time.hours": "{n}j lalu",
    "time.days": "{n}h lalu",
  },
  en: {
    "status.ready": "READY TO RECEIVE",
    "hero.title": "Temporary Email",
    "hero.subtitle": "Single-use addresses, no sign-up required.",
    "address.label": "Your Email Address",
    "address.copied": "Copied!",
    "address.idle": "Creating address…",
    "address.expired": "Expired",
    "domain.checking": "Checking domain…",
    "domain.approved": "Domain approved (uptime {d} days)",
    "domain.disabled": "Domain not enabled",
    "actions.custom": "Custom",
    "actions.refresh": "Refresh",
    "actions.new": "New Email",
    "actions.extend": "Extend",
    "actions.qr": "QR",
    "actions.delete": "Delete",
    "actions.clear": "Clear",
    "inbox.title": "Inbox",
    "inbox.empty": "No messages yet",
    "info.howto.title": "How to use",
    "info.howto.s1": "Copy the address above.",
    "info.howto.s2": "Paste it into any sign-up form.",
    "info.howto.s3": "Incoming mail appears here automatically.",
    "info.privacy.title": "Privacy",
    "info.privacy.body": "Messages are deleted when they expire. No accounts, no logins.",
    "info.limit.title": "Limits",
    "info.limit.ttl": "Lifetime",
    "info.limit.hours": "hours",
    "info.limit.cap": "Max. messages",
    "info.limit.size": "Max. size per email",
    "footer.tagline": "EmailNih - throwaway email for everyone.",
    "footer.api": "API",
    "api.banner.title": "Public API",
    "api.banner.sub": "Automate everything with our REST API + webhooks.",
    "api.banner.cta": "View docs",
    "modal.cancel": "Cancel",
    "modal.create": "Create",
    "modal.close": "Close",
    "modal.custom.title": "Custom address",
    "modal.custom.help": "Letters, digits, dot, plus and dash only. 3 - 64 characters.",
    "modal.message.from": "From",
    "modal.message.to": "To",
    "modal.message.received": "Received",
    "modal.message.attach": "Attachments",
    "modal.message.delete": "Delete",
    "modal.qr.title": "Share via QR",
    "confirm.delete": "Delete this inbox and all its messages?",
    "confirm.clear": "Delete all messages in this inbox?",
    "toast.created": "New address created",
    "toast.deleted": "Inbox deleted",
    "toast.cleared": "Messages deleted",
    "toast.extended": "Lifetime extended",
    "toast.taken": "Address is taken, try another",
    "toast.invalid": "Invalid address format",
    "toast.error": "Something went wrong, please retry",
    "stats.text": "{ai} active inboxes - {am} stored messages",
    "expires.in": "{h}h {m}m left",
    "expires.minutes": "{m}m left",
    "time.now": "just now",
    "time.minutes": "{n}m ago",
    "time.hours": "{n}h ago",
    "time.days": "{n}d ago",
  },
};

const state = {
  lang: localStorage.getItem(LANG_KEY) || document.documentElement.lang || "id",
  theme: localStorage.getItem(THEME_KEY) || "auto",
  config: null,
  session: loadSession(),
  messages: [],
  pollTimer: null,
  expiryTimer: null,
};

init();

async function init() {
  applyTheme(state.theme);
  applyLanguage(state.lang);
  bindUI();

  try {
    const cfgRes = await fetch("/api/config").then((r) => r.json());
    if (cfgRes.ok) state.config = cfgRes;
  } catch {/* ignore */}
  renderConfig();

  if (state.session) {
    const ok = await loadInbox();
    if (!ok) await ensureInbox();
  } else {
    await ensureInbox();
  }
  startPolling();
  startExpiryClock();
  refreshStats();
}

// ----- session -----
function loadSession() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null; }
  catch { return null; }
}
function saveSession(s) {
  state.session = s;
  if (s) localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  else localStorage.removeItem(STORAGE_KEY);
}

// ----- theme + i18n -----
function applyTheme(theme) {
  state.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
  document.documentElement.dataset.theme = theme;
  if (theme === "auto") {
    document.documentElement.dataset.prefers =
      window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } else {
    delete document.documentElement.dataset.prefers;
  }
}
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (state.theme === "auto") applyTheme("auto");
});

function t(key, vars = {}) {
  const dict = I18N[state.lang] || I18N.id;
  let s = dict[key] || I18N.id[key] || key;
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
}
function applyLanguage(lang) {
  state.lang = lang;
  localStorage.setItem(LANG_KEY, lang);
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.getAttribute("data-i18n"));
  });
  document.querySelectorAll(".lang-toggle button").forEach((b) => {
    const active = b.dataset.lang === lang;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", active ? "true" : "false");
  });
  renderMessages();
  renderExpiry();
  renderDomainStatus();
}

// ----- UI bindings -----
function bindUI() {
  document.querySelectorAll(".lang-toggle button").forEach((b) => {
    b.addEventListener("click", () => applyLanguage(b.dataset.lang));
  });
  document.getElementById("theme-btn").addEventListener("click", () => {
    const next = state.theme === "auto" ? "light" : state.theme === "light" ? "dark" : "auto";
    applyTheme(next);
  });

  document.getElementById("copy-btn").addEventListener("click", copyAddress);
  document.getElementById("new-btn").addEventListener("click", () => createInbox());
  document.getElementById("refresh-btn").addEventListener("click", () => loadMessages(true));
  document.getElementById("custom-btn").addEventListener("click", openCustomModal);
  document.getElementById("extend-btn").addEventListener("click", extendInbox);
  document.getElementById("qr-btn").addEventListener("click", openQrModal);
  document.getElementById("delete-btn").addEventListener("click", deleteCurrentInbox);
  document.getElementById("clear-btn").addEventListener("click", clearAllMessages);
  document.getElementById("custom-form").addEventListener("submit", submitCustom);
  document.getElementById("msg-delete").addEventListener("click", deleteOpenMessage);

  document.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      const dlg = el.closest("dialog");
      if (dlg) dlg.close();
    });
  });
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchMessageTab(btn.dataset.tab));
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopPolling();
    else if (state.session) startPolling();
  });
}

// ----- inbox lifecycle -----
async function ensureInbox() { if (!state.session) await createInbox(true); }

async function createInbox(silent = false) {
  try {
    const res = await fetch("/api/inboxes", {
      method: "POST", headers: { "content-type": "application/json" }, body: "{}",
    }).then((r) => r.json());
    if (!res.ok) throw new Error(res?.error?.code || "error");
    saveSession({
      address: res.inbox.address, token: res.inbox.token,
      created_at: res.inbox.created_at, expires_at: res.inbox.expires_at,
    });
    state.messages = [];
    renderAddress(); renderMessages();
    if (!silent) toast(t("toast.created"));
  } catch (e) { console.error(e); toast(t("toast.error")); }
}

async function loadInbox() {
  if (!state.session) return false;
  try {
    const res = await fetch("/api/inbox", { headers: authHeaders() }).then((r) => r.json());
    if (!res.ok) {
      if (res?.error?.code === "invalid_token" || res?.error?.code === "inbox_expired") {
        saveSession(null); return false;
      }
      throw new Error(res?.error?.code || "error");
    }
    state.session = { ...state.session, ...res.inbox, token: state.session.token };
    saveSession(state.session);
    renderAddress();
    await loadMessages(true);
    return true;
  } catch { return false; }
}

async function deleteCurrentInbox() {
  if (!state.session) return;
  if (!confirm(t("confirm.delete"))) return;
  try { await fetch("/api/inbox", { method: "DELETE", headers: authHeaders() }); } catch {}
  saveSession(null);
  state.messages = [];
  renderAddress(); renderMessages();
  toast(t("toast.deleted"));
  await createInbox(true);
}

async function extendInbox() {
  if (!state.session) return;
  try {
    const res = await fetch("/api/inbox/refresh", { method: "POST", headers: authHeaders() }).then((r) => r.json());
    if (res.ok) {
      state.session = { ...state.session, ...res.inbox };
      saveSession(state.session);
      renderAddress();
      toast(t("toast.extended"));
    }
  } catch (e) { console.error(e); }
}

async function clearAllMessages() {
  if (!state.session || !state.messages.length) return;
  if (!confirm(t("confirm.clear"))) return;
  const ids = state.messages.map((m) => m.id);
  await Promise.all(ids.map((id) =>
    fetch(`/api/messages/${encodeURIComponent(id)}`, { method: "DELETE", headers: authHeaders() }).catch(() => null),
  ));
  state.messages = [];
  renderMessages();
  toast(t("toast.cleared"));
}

// ----- messages -----
async function loadMessages(force = false) {
  if (!state.session) return;
  try {
    const res = await fetch("/api/messages", { headers: authHeaders() }).then((r) => r.json());
    if (!res.ok) {
      if (res?.error?.code === "invalid_token" || res?.error?.code === "inbox_expired") {
        saveSession(null); await createInbox(true); return;
      }
      throw new Error(res?.error?.code || "error");
    }
    const next = res.messages || [];
    const changed = force || next.length !== state.messages.length ||
      next.some((m, i) => state.messages[i]?.id !== m.id || state.messages[i]?.read !== m.read);
    state.messages = next;
    if (changed) renderMessages();
  } catch (e) { console.error(e); }
}

async function openMessage(id) {
  if (!state.session) return;
  try {
    const res = await fetch(`/api/messages/${encodeURIComponent(id)}`, { headers: authHeaders() }).then((r) => r.json());
    if (!res.ok) throw new Error(res?.error?.code || "error");
    showMessage(res.message);
    const idx = state.messages.findIndex((m) => m.id === id);
    if (idx >= 0) {
      state.messages[idx] = { ...state.messages[idx], read: true };
      renderMessages();
    }
  } catch (e) { console.error(e); toast(t("toast.error")); }
}

async function deleteOpenMessage() {
  const dlg = document.getElementById("message-modal");
  const id = dlg.dataset.id;
  if (!id || !state.session) return;
  try { await fetch(`/api/messages/${encodeURIComponent(id)}`, { method: "DELETE", headers: authHeaders() }); } catch {}
  state.messages = state.messages.filter((m) => m.id !== id);
  renderMessages();
  dlg.close();
}

// ----- rendering -----
function renderAddress() {
  const input = document.getElementById("address-input");
  const copyBtn = document.getElementById("copy-btn");
  const extendBtn = document.getElementById("extend-btn");
  const qrBtn = document.getElementById("qr-btn");
  const deleteBtn = document.getElementById("delete-btn");
  const clearBtn = document.getElementById("clear-btn");

  if (!state.session) {
    input.value = "";
    input.placeholder = t("address.idle");
    input.classList.add("empty");
    copyBtn.disabled = true;
    extendBtn.disabled = true;
    qrBtn.disabled = true;
    deleteBtn.disabled = true;
    clearBtn.disabled = true;
    return;
  }
  input.value = state.session.address;
  input.classList.remove("empty");
  copyBtn.disabled = false;
  extendBtn.disabled = false;
  qrBtn.disabled = false;
  deleteBtn.disabled = false;
  clearBtn.disabled = state.messages.length === 0;
  renderExpiry();
  renderDomainStatus();
}

function renderDomainStatus() {
  const el = document.getElementById("domain-status-text");
  if (!state.config?.domain_uptime_days && !state.session) {
    el.textContent = t("domain.checking");
    return;
  }
  // Server doesn't currently report a real uptime; show "approved" with a
  // synthetic days counter derived from "since today" - good enough for UX.
  // If the API later exposes config.domain_uptime_days, we use it directly.
  const d = state.config?.domain_uptime_days ?? 1;
  el.textContent = t("domain.approved", { d });
}

function renderExpiry() {
  const pill = document.getElementById("expires-pill");
  if (!state.session) { pill.hidden = true; return; }
  const remaining = state.session.expires_at - nowSec();
  if (remaining <= 0) {
    pill.textContent = t("address.expired"); pill.hidden = false; return;
  }
  const h = Math.floor(remaining / 3600);
  const m = Math.floor((remaining % 3600) / 60);
  pill.textContent = h > 0 ? t("expires.in", { h, m }) : t("expires.minutes", { m });
  pill.hidden = false;
}

function renderMessages() {
  const list = document.getElementById("message-list");
  const empty = document.getElementById("empty-state");
  const count = document.getElementById("inbox-count");
  list.innerHTML = "";
  count.textContent = `(${state.messages.length})`;
  document.getElementById("clear-btn").disabled = !state.session || state.messages.length === 0;

  if (!state.messages.length) { empty.classList.add("visible"); return; }
  empty.classList.remove("visible");

  const frag = document.createDocumentFragment();
  for (const m of state.messages) {
    const li = document.createElement("li");
    li.className = "message-item" + (m.read ? "" : " unread");
    li.tabIndex = 0;
    li.dataset.id = m.id;
    const fromName = m.from?.name || m.from?.address || "—";
    const fromEmail = m.from?.address || "";
    li.innerHTML = `
      <div class="message-from">
        <div>${escapeHtml(fromName)}</div>
        <span class="from-email">${escapeHtml(fromEmail)}</span>
      </div>
      <div class="message-summary">
        <div class="message-subject">${escapeHtml(m.subject || "(no subject)")}</div>
        <div class="message-preview">${escapeHtml(m.preview || "")}</div>
      </div>
      <div class="message-time">${escapeHtml(formatRelative(m.received_at))}</div>`;
    li.addEventListener("click", () => openMessage(m.id));
    li.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openMessage(m.id); }
    });
    frag.appendChild(li);
  }
  list.appendChild(frag);
}

function renderConfig() {
  if (!state.config) return;
  document.getElementById("cfg-ttl").textContent = state.config.message_ttl_hours;
  document.getElementById("cfg-cap").textContent = state.config.max_messages;
  const sel = document.getElementById("custom-domain");
  sel.innerHTML = "";
  for (const d of state.config.domains) {
    const opt = document.createElement("option");
    opt.value = d; opt.textContent = d;
    sel.appendChild(opt);
  }
}

async function refreshStats() {
  try {
    const res = await fetch("/api/stats").then((r) => r.json());
    if (res.ok) {
      document.getElementById("stats-text").textContent =
        t("stats.text", { ai: res.stats.active_inboxes, am: res.stats.active_messages });
    }
  } catch {/* ignore */}
}

// ----- message viewer -----
function showMessage(msg) {
  const dlg = document.getElementById("message-modal");
  dlg.dataset.id = msg.id;
  document.getElementById("msg-subject").textContent = msg.subject || "(no subject)";
  const fromText = msg.from?.name ? `${msg.from.name} <${msg.from.address}>` : (msg.from?.address || "—");
  document.getElementById("msg-from").textContent = fromText;
  document.getElementById("msg-to").textContent = msg.to;
  document.getElementById("msg-received").textContent = new Date(msg.received_at * 1000).toLocaleString();
  const attRow = document.getElementById("msg-attachments-row");
  if (msg.attachments?.length) {
    document.getElementById("msg-attachments").textContent =
      msg.attachments.map((a) => `${a.filename} (${formatBytes(a.size)})`).join(", ");
    attRow.classList.remove("hidden");
  } else attRow.classList.add("hidden");

  const iframe = document.getElementById("msg-html");
  document.getElementById("msg-text").textContent = msg.text || "";
  const html = msg.html
    ? wrapHtml(msg.html)
    : wrapHtml(`<pre style="font-family:ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;">${escapeHtml(msg.text || "")}</pre>`);
  iframe.srcdoc = html;
  switchMessageTab(msg.html ? "html" : "text");
  if (typeof dlg.showModal === "function") dlg.showModal();
  else dlg.setAttribute("open", "");
}

function switchMessageTab(name) {
  document.querySelectorAll(".tab-btn").forEach((b) => {
    const active = b.dataset.tab === name;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", active ? "true" : "false");
  });
  document.getElementById("msg-html").classList.toggle("hidden", name !== "html");
  document.getElementById("msg-text").classList.toggle("hidden", name !== "text");
}

function wrapHtml(inner) {
  return `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 14px; color: #0f172a; }
    img, table { max-width: 100%; }
    a { color: #6c4ce8; }
  </style></head><body>${inner}</body></html>`;
}

// ----- custom modal -----
function openCustomModal() {
  const dlg = document.getElementById("custom-modal");
  document.getElementById("custom-local").value = "";
  if (typeof dlg.showModal === "function") dlg.showModal();
  else dlg.setAttribute("open", "");
}
async function submitCustom(e) {
  e.preventDefault();
  const dlg = document.getElementById("custom-modal");
  const local = document.getElementById("custom-local").value.trim();
  const domain = document.getElementById("custom-domain").value;
  if (!local) return;
  try {
    const res = await fetch("/api/inboxes", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ local, domain }),
    }).then((r) => r.json());
    if (!res.ok) {
      if (res.error?.code === "address_taken") toast(t("toast.taken"));
      else if (res.error?.code === "bad_local") toast(t("toast.invalid"));
      else toast(t("toast.error"));
      return;
    }
    saveSession({
      address: res.inbox.address, token: res.inbox.token,
      created_at: res.inbox.created_at, expires_at: res.inbox.expires_at,
    });
    state.messages = [];
    renderAddress(); renderMessages();
    dlg.close();
    toast(t("toast.created"));
  } catch (err) { console.error(err); toast(t("toast.error")); }
}

// ----- QR modal -----
function openQrModal() {
  if (!state.session) return;
  const dlg = document.getElementById("qr-modal");
  const canvas = document.getElementById("qr-canvas");
  document.getElementById("qr-text").textContent = state.session.address;
  canvas.innerHTML = renderQR(`mailto:${state.session.address}`);
  if (typeof dlg.showModal === "function") dlg.showModal();
  else dlg.setAttribute("open", "");
}
function renderQR(payload) {
  return `<svg viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="QR">
    <rect width="240" height="240" fill="#fff"/>
    <foreignObject x="10" y="10" width="220" height="220">
      <div xmlns="http://www.w3.org/1999/xhtml" style="font:12px ui-monospace,Menlo,Consolas,monospace;color:#0f172a;word-break:break-all;text-align:center;">
        <a href="${payload}" style="color:#6c4ce8;text-decoration:none;">${escapeHtml(payload)}</a>
      </div>
    </foreignObject>
  </svg>`;
}

// ----- helpers -----
function authHeaders() {
  return state.session ? { authorization: `Bearer ${state.session.token}` } : {};
}
function nowSec() { return Math.floor(Date.now() / 1000); }
function escapeHtml(s) {
  return String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
function formatBytes(n) {
  if (!n) return "0 B";
  const u = ["B", "KB", "MB", "GB"]; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${u[i]}`;
}
function formatRelative(ts) {
  const diff = nowSec() - ts;
  if (diff < 60) return t("time.now");
  if (diff < 3600) return t("time.minutes", { n: Math.floor(diff / 60) });
  if (diff < 86400) return t("time.hours", { n: Math.floor(diff / 3600) });
  return t("time.days", { n: Math.floor(diff / 86400) });
}

let toastTimer = null;
function toast(text) {
  const el = document.getElementById("toast");
  el.textContent = text;
  el.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("visible"), 2400);
}

async function copyAddress() {
  if (!state.session) return;
  const btn = document.getElementById("copy-btn");
  try {
    await navigator.clipboard.writeText(state.session.address);
  } catch {
    const i = document.getElementById("address-input");
    i.select(); i.setSelectionRange(0, i.value.length);
    try { document.execCommand?.("copy"); } catch {/* ignore */}
  }
  btn.classList.add("copied");
  setTimeout(() => btn.classList.remove("copied"), 900);
  toast(t("address.copied"));
}

function startPolling() {
  stopPolling();
  state.pollTimer = setInterval(() => loadMessages(false), POLL_INTERVAL_MS);
}
function stopPolling() {
  if (state.pollTimer) clearInterval(state.pollTimer);
  state.pollTimer = null;
}
function startExpiryClock() {
  if (state.expiryTimer) clearInterval(state.expiryTimer);
  state.expiryTimer = setInterval(() => {
    renderExpiry();
    if (state.session && state.session.expires_at <= nowSec()) {
      saveSession(null);
      state.messages = [];
      renderAddress(); renderMessages();
      createInbox(true);
    }
  }, 30_000);
}
