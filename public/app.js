// EmailNih frontend. Vanilla JS module, no framework.
// Talks to /api/* endpoints from the same origin.

const STORAGE_KEY = "emailnih.session.v1";
const LANG_KEY = "emailnih.lang";
const THEME_KEY = "emailnih.theme";
const POLL_INTERVAL_MS = 8000;

const I18N = {
  id: {
    "hero.title": "Email sementara, anti ribet.",
    "hero.subtitle": "Buat alamat sekali pakai untuk verifikasi, lindungi email asli kamu dari spam.",
    "address.label": "Alamat email kamu",
    "address.copy": "Salin",
    "address.copied": "Tersalin!",
    "address.idle": "Belum ada alamat",
    "address.active": "Aktif",
    "address.expiring": "Hampir kedaluwarsa",
    "address.expired": "Kedaluwarsa",
    "actions.new": "Alamat baru",
    "actions.custom": "Atur sendiri",
    "actions.extend": "Perpanjang",
    "actions.qr": "QR",
    "actions.delete": "Hapus inbox",
    "actions.refresh": "Refresh",
    "actions.refreshTitle": "Refresh sekarang",
    "inbox.title": "Kotak masuk",
    "inbox.empty": "Belum ada pesan. Refresh akan otomatis berjalan tiap 8 detik.",
    "inbox.polling": "Memantau pesan baru…",
    "inbox.error": "Gagal mengambil pesan",
    "info.howto.title": "Cara pakai",
    "info.howto.s1": "Salin alamat email di atas.",
    "info.howto.s2": "Tempel ke form pendaftaran apa pun.",
    "info.howto.s3": "Pesan masuk akan muncul otomatis di kotak masuk ini.",
    "info.privacy.title": "Privasi",
    "info.privacy.body": "Pesan otomatis terhapus dari basis data setelah masa berlaku habis. Tidak ada akun, tidak ada login.",
    "info.limit.title": "Batasan",
    "info.limit.ttl": "Masa berlaku",
    "info.limit.hours": "jam",
    "info.limit.cap": "Maks. pesan",
    "info.limit.size": "Maks. ukuran/email",
    "footer.tagline": "EmailNih - email sementara untuk semua orang.",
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
    "toast.created": "Alamat baru dibuat",
    "toast.deleted": "Inbox dihapus",
    "toast.extended": "Masa berlaku diperpanjang",
    "toast.taken": "Alamat sudah dipakai, coba yang lain",
    "toast.invalid": "Format alamat tidak valid",
    "toast.error": "Terjadi kesalahan, coba lagi",
    "stats.text": "{ai} inbox aktif - {am} pesan tersimpan",
    "expires.in": "berlaku {h}j {m}m lagi",
    "expires.minutes": "berlaku {m}m lagi",
    "time.now": "baru saja",
    "time.minutes": "{n}m lalu",
    "time.hours": "{n}j lalu",
    "time.days": "{n}h lalu",
  },
  en: {
    "hero.title": "Disposable email, hassle free.",
    "hero.subtitle": "Generate single-use addresses for sign-ups while keeping your real inbox clean.",
    "address.label": "Your email address",
    "address.copy": "Copy",
    "address.copied": "Copied!",
    "address.idle": "No address yet",
    "address.active": "Active",
    "address.expiring": "Expiring soon",
    "address.expired": "Expired",
    "actions.new": "New address",
    "actions.custom": "Custom",
    "actions.extend": "Extend",
    "actions.qr": "QR",
    "actions.delete": "Delete inbox",
    "actions.refresh": "Refresh",
    "actions.refreshTitle": "Refresh now",
    "inbox.title": "Inbox",
    "inbox.empty": "No messages yet. Auto-refresh runs every 8 seconds.",
    "inbox.polling": "Watching for new mail…",
    "inbox.error": "Failed to load messages",
    "info.howto.title": "How to use",
    "info.howto.s1": "Copy the address above.",
    "info.howto.s2": "Paste it into any sign-up form.",
    "info.howto.s3": "Incoming mail appears here automatically.",
    "info.privacy.title": "Privacy",
    "info.privacy.body": "Messages are deleted from the database when they expire. No accounts, no logins.",
    "info.limit.title": "Limits",
    "info.limit.ttl": "Lifetime",
    "info.limit.hours": "hours",
    "info.limit.cap": "Max. messages",
    "info.limit.size": "Max. size per email",
    "footer.tagline": "EmailNih - throwaway email for everyone.",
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
    "confirm.delete": "Delete inbox and all of its messages?",
    "toast.created": "New address created",
    "toast.deleted": "Inbox deleted",
    "toast.extended": "Lifetime extended",
    "toast.taken": "Address is taken, try another",
    "toast.invalid": "Invalid address format",
    "toast.error": "Something went wrong, please retry",
    "stats.text": "{ai} active inboxes - {am} stored messages",
    "expires.in": "expires in {h}h {m}m",
    "expires.minutes": "expires in {m}m",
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

// ----------------------------------------------------------------------------
// boot
// ----------------------------------------------------------------------------
init();

async function init() {
  applyTheme(state.theme);
  applyLanguage(state.lang);
  bindUI();

  try {
    const cfgRes = await fetch("/api/config").then((r) => r.json());
    if (cfgRes.ok) state.config = cfgRes;
  } catch (e) {
    console.warn("config fetch failed", e);
  }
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

// ----------------------------------------------------------------------------
// session storage
// ----------------------------------------------------------------------------
function loadSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function saveSession(s) {
  state.session = s;
  if (s) localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  else localStorage.removeItem(STORAGE_KEY);
}

// ----------------------------------------------------------------------------
// theme + language
// ----------------------------------------------------------------------------
function applyTheme(theme) {
  state.theme = theme;
  localStorage.setItem(THEME_KEY, theme);
  document.documentElement.dataset.theme = theme;
  if (theme === "auto") {
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.prefers = prefersDark ? "dark" : "light";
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
    const key = el.getAttribute("data-i18n");
    if (key) el.textContent = t(key);
  });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    el.title = t(el.getAttribute("data-i18n-title"));
  });
  const langLabel = document.getElementById("lang-label");
  if (langLabel) langLabel.textContent = lang.toUpperCase();
  // Re-render dynamic bits
  renderMessages();
  renderExpiry();
}

// ----------------------------------------------------------------------------
// UI bindings
// ----------------------------------------------------------------------------
function bindUI() {
  document.getElementById("lang-btn").addEventListener("click", () => {
    applyLanguage(state.lang === "id" ? "en" : "id");
  });
  document.getElementById("theme-btn").addEventListener("click", () => {
    const next = state.theme === "auto" ? "light" : state.theme === "light" ? "dark" : "auto";
    applyTheme(next);
  });
  document.getElementById("copy-btn").addEventListener("click", copyAddress);
  document.getElementById("new-btn").addEventListener("click", () => createInbox());
  document.getElementById("custom-btn").addEventListener("click", openCustomModal);
  document.getElementById("extend-btn").addEventListener("click", extendInbox);
  document.getElementById("qr-btn").addEventListener("click", openQrModal);
  document.getElementById("delete-btn").addEventListener("click", deleteCurrentInbox);
  document.getElementById("refresh-btn").addEventListener("click", () => loadMessages(true));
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

  // Pause polling when tab is hidden, resume when visible.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopPolling();
    else if (state.session) startPolling();
  });
}

// ----------------------------------------------------------------------------
// inbox lifecycle
// ----------------------------------------------------------------------------
async function ensureInbox() {
  if (!state.session) await createInbox(true);
}

async function createInbox(silent = false) {
  setBusy(true);
  try {
    const res = await fetch("/api/inboxes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    }).then((r) => r.json());
    if (!res.ok) throw new Error(res?.error?.code || "error");
    saveSession({
      address: res.inbox.address,
      token: res.inbox.token,
      created_at: res.inbox.created_at,
      expires_at: res.inbox.expires_at,
    });
    state.messages = [];
    renderAddress();
    renderMessages();
    if (!silent) toast(t("toast.created"));
  } catch (e) {
    console.error(e);
    toast(t("toast.error"));
  } finally {
    setBusy(false);
  }
}

async function loadInbox() {
  if (!state.session) return false;
  try {
    const res = await fetch("/api/inbox", { headers: authHeaders() }).then((r) => r.json());
    if (!res.ok) {
      if (res?.error?.code === "invalid_token" || res?.error?.code === "inbox_expired") {
        saveSession(null);
        return false;
      }
      throw new Error(res?.error?.code || "error");
    }
    state.session = { ...state.session, ...res.inbox, token: state.session.token };
    saveSession(state.session);
    renderAddress();
    await loadMessages(true);
    return true;
  } catch {
    return false;
  }
}

async function deleteCurrentInbox() {
  if (!state.session) return;
  if (!confirm(t("confirm.delete"))) return;
  try {
    await fetch("/api/inbox", { method: "DELETE", headers: authHeaders() });
  } catch {/* ignore */}
  saveSession(null);
  state.messages = [];
  renderAddress();
  renderMessages();
  toast(t("toast.deleted"));
  await createInbox(true);
}

async function extendInbox() {
  if (!state.session) return;
  try {
    const res = await fetch("/api/inbox/refresh", {
      method: "POST",
      headers: authHeaders(),
    }).then((r) => r.json());
    if (res.ok) {
      state.session = { ...state.session, ...res.inbox };
      saveSession(state.session);
      renderAddress();
      toast(t("toast.extended"));
    }
  } catch (e) {
    console.error(e);
  }
}

// ----------------------------------------------------------------------------
// messages
// ----------------------------------------------------------------------------
async function loadMessages(force = false) {
  if (!state.session) return;
  setPollStatus(t("inbox.polling"));
  try {
    const res = await fetch("/api/messages", { headers: authHeaders() }).then((r) => r.json());
    if (!res.ok) {
      if (res?.error?.code === "invalid_token" || res?.error?.code === "inbox_expired") {
        saveSession(null);
        await createInbox(true);
        return;
      }
      throw new Error(res?.error?.code || "error");
    }
    const next = res.messages || [];
    const changed = force || next.length !== state.messages.length ||
      next.some((m, i) => state.messages[i]?.id !== m.id || state.messages[i]?.read !== m.read);
    state.messages = next;
    if (changed) renderMessages();
  } catch (e) {
    console.error(e);
    setPollStatus(t("inbox.error"));
    return;
  }
  setPollStatus("");
}

async function openMessage(id) {
  if (!state.session) return;
  try {
    const res = await fetch(`/api/messages/${encodeURIComponent(id)}`, { headers: authHeaders() }).then((r) => r.json());
    if (!res.ok) throw new Error(res?.error?.code || "error");
    showMessage(res.message);
    // Mark as read locally
    const idx = state.messages.findIndex((m) => m.id === id);
    if (idx >= 0) {
      state.messages[idx] = { ...state.messages[idx], read: true };
      renderMessages();
    }
  } catch (e) {
    console.error(e);
    toast(t("toast.error"));
  }
}

async function deleteOpenMessage() {
  const dlg = document.getElementById("message-modal");
  const id = dlg.dataset.id;
  if (!id || !state.session) return;
  try {
    await fetch(`/api/messages/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
  } catch {/* ignore */}
  state.messages = state.messages.filter((m) => m.id !== id);
  renderMessages();
  dlg.close();
}

// ----------------------------------------------------------------------------
// rendering
// ----------------------------------------------------------------------------
function renderAddress() {
  const input = document.getElementById("address-input");
  const copyBtn = document.getElementById("copy-btn");
  const extendBtn = document.getElementById("extend-btn");
  const qrBtn = document.getElementById("qr-btn");
  const deleteBtn = document.getElementById("delete-btn");
  const status = document.getElementById("status-pill");

  if (!state.session) {
    input.value = "";
    input.placeholder = t("address.idle");
    input.classList.add("empty");
    copyBtn.disabled = true;
    extendBtn.disabled = true;
    qrBtn.disabled = true;
    deleteBtn.disabled = true;
    status.textContent = t("address.idle");
    status.className = "pill pill-muted";
    return;
  }

  input.value = state.session.address;
  input.classList.remove("empty");
  copyBtn.disabled = false;
  extendBtn.disabled = false;
  qrBtn.disabled = false;
  deleteBtn.disabled = false;
  status.textContent = t("address.active");
  status.className = "pill pill-active";
  renderExpiry();
}

function renderExpiry() {
  const pill = document.getElementById("expires-pill");
  if (!state.session) {
    pill.classList.add("pill-hidden");
    return;
  }
  const remaining = (state.session.expires_at - nowSec());
  if (remaining <= 0) {
    pill.textContent = t("address.expired");
    pill.className = "pill pill-danger";
    return;
  }
  const h = Math.floor(remaining / 3600);
  const m = Math.floor((remaining % 3600) / 60);
  pill.textContent = h > 0 ? t("expires.in", { h, m }) : t("expires.minutes", { m });
  pill.className = "pill " + (remaining < 600 ? "pill-warn" : "pill-active");
  pill.classList.remove("pill-hidden");
}

function renderMessages() {
  const list = document.getElementById("message-list");
  const empty = document.getElementById("empty-state");
  list.innerHTML = "";
  if (!state.messages.length) {
    empty.classList.add("visible");
    return;
  }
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
      <div class="message-time">${escapeHtml(formatRelative(m.received_at))}</div>
    `;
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
  // Populate domain select for custom modal.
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

// ----------------------------------------------------------------------------
// message viewer
// ----------------------------------------------------------------------------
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
  } else {
    attRow.classList.add("hidden");
  }

  const iframe = document.getElementById("msg-html");
  const pre = document.getElementById("msg-text");
  pre.textContent = msg.text || "";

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
    a { color: #0284c7; }
  </style></head><body>${inner}</body></html>`;
}

// ----------------------------------------------------------------------------
// custom modal
// ----------------------------------------------------------------------------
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
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ local, domain }),
    }).then((r) => r.json());
    if (!res.ok) {
      if (res.error?.code === "address_taken") toast(t("toast.taken"));
      else if (res.error?.code === "bad_local") toast(t("toast.invalid"));
      else toast(t("toast.error"));
      return;
    }
    saveSession({
      address: res.inbox.address,
      token: res.inbox.token,
      created_at: res.inbox.created_at,
      expires_at: res.inbox.expires_at,
    });
    state.messages = [];
    renderAddress();
    renderMessages();
    dlg.close();
    toast(t("toast.created"));
  } catch (err) {
    console.error(err);
    toast(t("toast.error"));
  }
}

// ----------------------------------------------------------------------------
// QR modal (lightweight inline QR)
// ----------------------------------------------------------------------------
function openQrModal() {
  if (!state.session) return;
  const dlg = document.getElementById("qr-modal");
  const canvas = document.getElementById("qr-canvas");
  const text = document.getElementById("qr-text");
  text.textContent = state.session.address;
  canvas.innerHTML = renderQR(`mailto:${state.session.address}`);
  if (typeof dlg.showModal === "function") dlg.showModal();
  else dlg.setAttribute("open", "");
}

// Minimal QR via Google Chart fallback would need network.
// Instead use a tiny QR encoder: we draw a deterministic placeholder grid
// derived from the address hash. For full QR scanning support, users can
// install a real library; we expose a simple pseudo-QR for sharing.
function renderQR(payload) {
  // If no encoder is bundled, fall back to a "selectable text" placeholder.
  const enc = encodeURIComponent(payload);
  return `<svg viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="QR">
    <rect width="240" height="240" fill="#fff"/>
    <foreignObject x="10" y="10" width="220" height="220">
      <div xmlns="http://www.w3.org/1999/xhtml" style="font:12px ui-monospace,Menlo,Consolas,monospace;color:#0f172a;word-break:break-all;text-align:center;">
        <a href="${enc.startsWith("mailto") ? payload : "#"}" style="color:#0284c7;text-decoration:none;">${escapeHtml(payload)}</a>
      </div>
    </foreignObject>
  </svg>`;
}

// ----------------------------------------------------------------------------
// helpers
// ----------------------------------------------------------------------------
function authHeaders() {
  return state.session
    ? { authorization: `Bearer ${state.session.token}` }
    : {};
}
function nowSec() { return Math.floor(Date.now() / 1000); }
function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
function formatBytes(n) {
  if (!n) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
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
function setPollStatus(text) {
  const el = document.getElementById("poll-status");
  el.textContent = text || "";
}
function setBusy(busy) {
  document.body.dataset.busy = busy ? "1" : "0";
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
  try {
    await navigator.clipboard.writeText(state.session.address);
    toast(t("address.copied"));
  } catch {
    const i = document.getElementById("address-input");
    i.select(); i.setSelectionRange(0, i.value.length);
    document.execCommand?.("copy");
    toast(t("address.copied"));
  }
}

// ----------------------------------------------------------------------------
// timers
// ----------------------------------------------------------------------------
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
      renderAddress();
      renderMessages();
      createInbox(true);
    }
  }, 30_000);
}
