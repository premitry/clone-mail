// EmailNih admin SPA. Vanilla JS, talks to /api/admin/*.
// Token kept in sessionStorage so it's cleared when the tab closes.

const TOKEN_KEY = "emailnih.admin.token";
const THEME_KEY = "emailnih.theme";
const PAGE_SIZE = 25;

const state = {
  token: sessionStorage.getItem(TOKEN_KEY) || "",
  theme: localStorage.getItem(THEME_KEY) || "auto",
  config: null,
  domains: [],
  inboxes: { rows: [], total: 0, offset: 0, q: "", domain: "" },
  apikeys: [],
  currentTab: "overview",
};

// ----------------------------------------------------------------------------
// boot
// ----------------------------------------------------------------------------
init();

async function init() {
  applyTheme(state.theme);
  bindUI();

  if (state.token) {
    const ok = await verifyToken();
    if (ok) showDashboard();
    else showLogin();
  } else {
    showLogin();
  }
}

function bindUI() {
  document.getElementById("login-form").addEventListener("submit", onLogin);
  document.getElementById("logout-btn").addEventListener("click", onLogout);
  document.getElementById("theme-btn").addEventListener("click", () => {
    const next = state.theme === "auto" ? "light" : state.theme === "light" ? "dark" : "auto";
    applyTheme(next);
  });

  document.querySelectorAll(".admin-tabs .tab-btn").forEach((b) => {
    b.addEventListener("click", () => switchTab(b.dataset.tab));
  });

  document.getElementById("add-domain-btn").addEventListener("click", openAddDomain);
  document.getElementById("add-domain-form").addEventListener("submit", onAddDomain);

  document.getElementById("inbox-search").addEventListener("input", debounce(() => {
    state.inboxes.q = document.getElementById("inbox-search").value.trim();
    state.inboxes.offset = 0;
    loadInboxes();
  }, 250));
  document.getElementById("inbox-domain-filter").addEventListener("change", () => {
    state.inboxes.domain = document.getElementById("inbox-domain-filter").value;
    state.inboxes.offset = 0;
    loadInboxes();
  });
  document.getElementById("inbox-reload").addEventListener("click", () => loadInboxes());
  document.getElementById("inbox-prev").addEventListener("click", () => {
    state.inboxes.offset = Math.max(0, state.inboxes.offset - PAGE_SIZE);
    loadInboxes();
  });
  document.getElementById("inbox-next").addEventListener("click", () => {
    if (state.inboxes.offset + PAGE_SIZE < state.inboxes.total) {
      state.inboxes.offset += PAGE_SIZE;
      loadInboxes();
    }
  });

  document.getElementById("cleanup-btn").addEventListener("click", runCleanup);

  // API key modal
  document.getElementById("add-key-btn").addEventListener("click", openAddKey);
  document.getElementById("add-key-form").addEventListener("submit", onAddKey);
  document.getElementById("show-key-copy").addEventListener("click", copySecretBox.bind(null, "show-key-value"));
  document.getElementById("show-key-secret-copy").addEventListener("click", copySecretBox.bind(null, "show-key-secret-value"));

  document.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      const dlg = el.closest("dialog");
      if (dlg) dlg.close();
    });
  });

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (state.theme === "auto") applyTheme("auto");
  });
}

// ----------------------------------------------------------------------------
// auth
// ----------------------------------------------------------------------------
async function onLogin(e) {
  e.preventDefault();
  const errEl = document.getElementById("login-error");
  errEl.textContent = "";
  const token = document.getElementById("admin-token").value.trim();
  if (!token) return;
  try {
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    }).then((r) => r.json());
    if (!res.ok) {
      errEl.textContent = res?.error?.message || "Login gagal";
      return;
    }
    state.token = token;
    sessionStorage.setItem(TOKEN_KEY, token);
    showDashboard();
  } catch (err) {
    errEl.textContent = "Tidak bisa terhubung ke server";
  }
}

async function verifyToken() {
  try {
    const res = await api("/api/admin/me");
    return !!res?.ok;
  } catch {
    return false;
  }
}

function onLogout() {
  state.token = "";
  sessionStorage.removeItem(TOKEN_KEY);
  showLogin();
}

function showLogin() {
  document.getElementById("login-screen").classList.remove("hidden");
  document.getElementById("dashboard").classList.add("hidden");
  document.getElementById("logout-btn").classList.add("hidden");
  document.getElementById("admin-token").value = "";
  setTimeout(() => document.getElementById("admin-token").focus(), 50);
}

function showDashboard() {
  document.getElementById("login-screen").classList.add("hidden");
  document.getElementById("dashboard").classList.remove("hidden");
  document.getElementById("logout-btn").classList.remove("hidden");
  loadOverview();
  loadConfig();
}

// ----------------------------------------------------------------------------
// API helper
// ----------------------------------------------------------------------------
async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: {
      authorization: `Bearer ${state.token}`,
      "content-type": "application/json",
      ...(opts.headers || {}),
    },
  });
  let data = null;
  try { data = await res.json(); } catch {}
  if (res.status === 401) {
    onLogout();
    throw new Error("unauthorized");
  }
  if (!data?.ok) {
    const msg = data?.error?.message || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

async function loadConfig() {
  try {
    const cfg = await fetch("/api/config").then((r) => r.json());
    if (cfg.ok) {
      state.config = cfg;
      document.getElementById("info-site").textContent = cfg.site_name;
      document.getElementById("info-lang").textContent = cfg.default_lang;
      document.getElementById("info-inbox-ttl").textContent = `${cfg.inbox_ttl_hours} jam`;
      document.getElementById("info-msg-ttl").textContent = `${cfg.message_ttl_hours} jam`;
      document.getElementById("info-cap").textContent = String(cfg.max_messages);
    }
  } catch {/* non-critical */}
}

// ----------------------------------------------------------------------------
// tabs
// ----------------------------------------------------------------------------
function switchTab(name) {
  state.currentTab = name;
  document.querySelectorAll(".admin-tabs .tab-btn").forEach((b) => {
    const active = b.dataset.tab === name;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", active ? "true" : "false");
  });
  ["overview", "domains", "inboxes", "tools"].forEach((t) => {
    document.getElementById(`tab-${t}`).classList.toggle("hidden", t !== name);
  });
  if (name === "overview") loadOverview();
  else if (name === "domains") loadDomains();
  else if (name === "inboxes") { loadDomainsForFilter(); loadInboxes(); }
  else if (name === "apikeys") loadApiKeys();
}

// ----------------------------------------------------------------------------
// overview
// ----------------------------------------------------------------------------
async function loadOverview() {
  try {
    const res = await api("/api/admin/stats");
    const s = res.stats;
    setText("stat-active-inbox", s.active_inboxes);
    setText("stat-active-msg",  s.active_messages);
    setText("stat-recent-inbox", s.recent_inboxes_24h);
    setText("stat-recent-msg",  s.recent_messages_24h);
    setText("stat-total-inbox", s.total_inboxes);
    setText("stat-total-msg",  s.total_messages);

    const tbody = document.getElementById("domain-stats-body");
    tbody.innerHTML = "";
    if (!s.domains.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="muted">Belum ada domain.</td></tr>`;
      return;
    }
    for (const d of s.domains) {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><code>${escapeHtml(d.domain)}</code></td>
        <td>${d.enabled ? `<span class="badge badge-ok">aktif</span>` : `<span class="badge badge-warn">nonaktif</span>`}</td>
        <td class="num">${d.active_inboxes}</td>
        <td class="num">${d.inboxes}</td>
        <td class="num">${d.active_messages}</td>
        <td class="num">${d.messages}</td>`;
      tbody.appendChild(tr);
    }
  } catch (e) {
    toast(e.message);
  }
}

// ----------------------------------------------------------------------------
// domains
// ----------------------------------------------------------------------------
async function loadDomains() {
  try {
    const res = await api("/api/admin/domains");
    state.domains = res.domains;
    renderDomains();
  } catch (e) {
    toast(e.message);
  }
}

function renderDomains() {
  const tbody = document.getElementById("domains-body");
  tbody.innerHTML = "";
  if (!state.domains.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="muted">Belum ada domain.</td></tr>`;
    return;
  }
  for (const d of state.domains) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><code>${escapeHtml(d.domain)}</code></td>
      <td>
        <label class="switch">
          <input type="checkbox" ${d.enabled ? "checked" : ""} data-action="toggle" data-domain="${escapeHtml(d.domain)}" />
          <span class="switch-track"></span>
        </label>
      </td>
      <td>${escapeHtml(d.note || "")}</td>
      <td class="muted small">${formatDate(d.added_at)}</td>
      <td class="actions-col">
        <button class="danger-btn" data-action="delete" data-domain="${escapeHtml(d.domain)}">Hapus</button>
      </td>`;
    tbody.appendChild(tr);
  }
  tbody.querySelectorAll('[data-action="toggle"]').forEach((el) => {
    el.addEventListener("change", () => toggleDomain(el.dataset.domain, el.checked));
  });
  tbody.querySelectorAll('[data-action="delete"]').forEach((el) => {
    el.addEventListener("click", () => deleteDomain(el.dataset.domain));
  });
}

function openAddDomain() {
  document.getElementById("new-domain").value = "";
  document.getElementById("new-domain-note").value = "";
  document.getElementById("new-domain-enabled").checked = true;
  document.getElementById("add-domain-modal").showModal();
}

async function onAddDomain(e) {
  e.preventDefault();
  const dlg = document.getElementById("add-domain-modal");
  const domain = document.getElementById("new-domain").value.trim().toLowerCase();
  const note = document.getElementById("new-domain-note").value.trim();
  const enabled = document.getElementById("new-domain-enabled").checked;
  try {
    await api("/api/admin/domains", {
      method: "POST",
      body: JSON.stringify({ domain, note: note || null, enabled }),
    });
    dlg.close();
    toast(`Domain ${domain} ditambahkan`);
    loadDomains();
  } catch (err) {
    toast(err.message);
  }
}

async function toggleDomain(domain, enabled) {
  try {
    await api(`/api/admin/domains/${encodeURIComponent(domain)}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled }),
    });
    toast(`${domain} ${enabled ? "diaktifkan" : "dinonaktifkan"}`);
  } catch (e) {
    toast(e.message);
    loadDomains(); // revert UI
  }
}

async function deleteDomain(domain) {
  const ok = await confirmDialog(
    "Hapus domain?",
    `Hapus ${domain}? Inbox aktif di domain ini akan ikut terhapus (cascade).`,
  );
  if (!ok) return;
  try {
    await api(`/api/admin/domains/${encodeURIComponent(domain)}?cascade=1`, { method: "DELETE" });
    toast(`${domain} dihapus`);
    loadDomains();
  } catch (e) {
    toast(e.message);
  }
}

// ----------------------------------------------------------------------------
// inboxes
// ----------------------------------------------------------------------------
async function loadDomainsForFilter() {
  if (!state.domains.length) {
    try {
      const res = await api("/api/admin/domains");
      state.domains = res.domains;
    } catch {/* ignore */}
  }
  const sel = document.getElementById("inbox-domain-filter");
  const current = sel.value;
  sel.innerHTML = `<option value="">Semua domain</option>` +
    state.domains.map((d) => `<option value="${escapeHtml(d.domain)}">${escapeHtml(d.domain)}</option>`).join("");
  sel.value = current;
}

async function loadInboxes() {
  const params = new URLSearchParams();
  if (state.inboxes.q) params.set("q", state.inboxes.q);
  if (state.inboxes.domain) params.set("domain", state.inboxes.domain);
  params.set("limit", String(PAGE_SIZE));
  params.set("offset", String(state.inboxes.offset));
  try {
    const res = await api(`/api/admin/inboxes?${params}`);
    state.inboxes.rows = res.inboxes;
    state.inboxes.total = res.total;
    renderInboxes();
  } catch (e) {
    toast(e.message);
  }
}

function renderInboxes() {
  const tbody = document.getElementById("inbox-body");
  tbody.innerHTML = "";
  if (!state.inboxes.rows.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="muted">Tidak ada hasil.</td></tr>`;
  } else {
    for (const r of state.inboxes.rows) {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><code>${escapeHtml(r.address)}</code></td>
        <td class="num">${r.message_count}</td>
        <td class="num">${r.unread_count > 0 ? `<strong>${r.unread_count}</strong>` : "0"}</td>
        <td class="muted small">${formatDate(r.created_at)}</td>
        <td class="muted small">${formatDate(r.expires_at)}</td>
        <td class="muted small">${formatDate(r.last_seen_at)}</td>
        <td class="actions-col">
          <button class="danger-btn" data-address="${escapeHtml(r.address)}">Hapus</button>
        </td>`;
      tbody.appendChild(tr);
    }
    tbody.querySelectorAll("button[data-address]").forEach((b) => {
      b.addEventListener("click", () => forceDeleteInbox(b.dataset.address));
    });
  }
  const start = state.inboxes.total === 0 ? 0 : state.inboxes.offset + 1;
  const end = Math.min(state.inboxes.offset + state.inboxes.rows.length, state.inboxes.total);
  document.getElementById("inbox-page-info").textContent = `${start}–${end} dari ${state.inboxes.total}`;
  document.getElementById("inbox-prev").disabled = state.inboxes.offset === 0;
  document.getElementById("inbox-next").disabled = state.inboxes.offset + PAGE_SIZE >= state.inboxes.total;
}

async function forceDeleteInbox(address) {
  const ok = await confirmDialog("Hapus inbox?", `Hapus paksa ${address} dan semua pesannya?`);
  if (!ok) return;
  try {
    await api(`/api/admin/inboxes/${encodeURIComponent(address)}`, { method: "DELETE" });
    toast(`${address} dihapus`);
    loadInboxes();
  } catch (e) {
    toast(e.message);
  }
}

// ----------------------------------------------------------------------------
// tools
// ----------------------------------------------------------------------------
async function runCleanup() {
  const out = document.getElementById("cleanup-result");
  out.textContent = "Berjalan…";
  try {
    const res = await api("/api/admin/cleanup", { method: "POST" });
    out.textContent = `Selesai: ${res.messages} pesan + ${res.inboxes} inbox dihapus.`;
    toast("Cleanup selesai");
  } catch (e) {
    out.textContent = e.message;
  }
}

// ----------------------------------------------------------------------------
// theme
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

// ----------------------------------------------------------------------------
// helpers
// ----------------------------------------------------------------------------
function setText(id, v) { const el = document.getElementById(id); if (el) el.textContent = String(v); }
function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
function formatDate(unix) {
  if (!unix) return "—";
  const d = new Date(unix * 1000);
  return d.toLocaleString();
}
function debounce(fn, ms) {
  let t = null;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}
let toastTimer = null;
function toast(text) {
  const el = document.getElementById("toast");
  el.textContent = text;
  el.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("visible"), 2600);
}

function confirmDialog(title, body) {
  return new Promise((resolve) => {
    const dlg = document.getElementById("confirm-modal");
    document.getElementById("confirm-title").textContent = title;
    document.getElementById("confirm-body").textContent = body;
    const ok = document.getElementById("confirm-ok");
    const handler = () => { cleanup(); resolve(true); };
    const onClose = () => { cleanup(); resolve(false); };
    function cleanup() {
      ok.removeEventListener("click", handler);
      dlg.removeEventListener("close", onClose);
      dlg.close();
    }
    ok.addEventListener("click", handler);
    dlg.addEventListener("close", onClose);
    dlg.showModal();
  });
}



// ----------------------------------------------------------------------------
// API keys
// ----------------------------------------------------------------------------
async function loadApiKeys() {
  try {
    const res = await api("/api/admin/api-keys");
    state.apikeys = res.api_keys;
    renderApiKeys();
  } catch (e) {
    toast(e.message);
  }
}

function renderApiKeys() {
  const tbody = document.getElementById("apikeys-body");
  tbody.innerHTML = "";
  if (!state.apikeys.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="muted">Belum ada API key.</td></tr>`;
    return;
  }
  for (const k of state.apikeys) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(k.name)}</td>
      <td><code>${escapeHtml(k.prefix)}…</code></td>
      <td class="num">${k.rate_limit}</td>
      <td class="muted small">${k.webhook_url ? `${escapeHtml(k.webhook_url)}${k.has_webhook_secret ? " 🔒" : ""}` : "-"}</td>
      <td>
        <label class="switch">
          <input type="checkbox" ${k.enabled ? "checked" : ""} data-action="toggle" data-id="${k.id}" />
          <span class="switch-track"></span>
        </label>
      </td>
      <td class="muted small">${k.last_used_at ? formatDate(k.last_used_at) : "-"}</td>
      <td class="actions-col">
        <button class="ghost-btn" data-action="rotate-secret" data-id="${k.id}" title="Rotate webhook secret">↻</button>
        <button class="danger-btn" data-action="delete" data-id="${k.id}">Hapus</button>
      </td>`;
    tbody.appendChild(tr);
  }
  tbody.querySelectorAll('[data-action="toggle"]').forEach((el) => {
    el.addEventListener("change", () => toggleApiKey(el.dataset.id, el.checked));
  });
  tbody.querySelectorAll('[data-action="rotate-secret"]').forEach((el) => {
    el.addEventListener("click", () => rotateWebhookSecret(el.dataset.id));
  });
  tbody.querySelectorAll('[data-action="delete"]').forEach((el) => {
    el.addEventListener("click", () => deleteApiKey(el.dataset.id));
  });
}

function openAddKey() {
  document.getElementById("new-key-name").value = "";
  document.getElementById("new-key-rate").value = "60";
  document.getElementById("new-key-webhook").value = "";
  document.getElementById("new-key-note").value = "";
  document.getElementById("new-key-secret").checked = true;
  document.getElementById("add-key-modal").showModal();
}

async function onAddKey(e) {
  e.preventDefault();
  const dlg = document.getElementById("add-key-modal");
  const body = {
    name: document.getElementById("new-key-name").value.trim(),
    rate_limit: parseInt(document.getElementById("new-key-rate").value, 10) || 60,
    webhook_url: document.getElementById("new-key-webhook").value.trim() || null,
    set_webhook_secret: document.getElementById("new-key-secret").checked,
    note: document.getElementById("new-key-note").value.trim() || null,
  };
  try {
    const res = await api("/api/admin/api-keys", { method: "POST", body: JSON.stringify(body) });
    dlg.close();
    showOnceCreatedKey(res.api_key);
    loadApiKeys();
  } catch (err) {
    toast(err.message);
  }
}

function showOnceCreatedKey(k) {
  const dlg = document.getElementById("show-key-modal");
  const valueEl = document.getElementById("show-key-value");
  valueEl.dataset.value = k.plaintext;
  // Insert plaintext but keep the copy button.
  valueEl.firstChild?.nodeType === 3 ? valueEl.firstChild.remove() : null;
  valueEl.insertBefore(document.createTextNode(k.plaintext + " "), valueEl.firstChild);

  const secretRow = document.getElementById("show-key-secret-row");
  if (k.webhook_secret) {
    secretRow.classList.remove("hidden");
    const sEl = document.getElementById("show-key-secret-value");
    sEl.dataset.value = k.webhook_secret;
    sEl.firstChild?.nodeType === 3 ? sEl.firstChild.remove() : null;
    sEl.insertBefore(document.createTextNode(k.webhook_secret + " "), sEl.firstChild);
  } else {
    secretRow.classList.add("hidden");
  }
  dlg.showModal();
}

function copySecretBox(elId) {
  const el = document.getElementById(elId);
  const v = el.dataset.value || "";
  navigator.clipboard?.writeText(v).then(() => toast("Tersalin"));
}

async function toggleApiKey(id, enabled) {
  try {
    await api(`/api/admin/api-keys/${id}`, { method: "PATCH", body: JSON.stringify({ enabled }) });
    toast(enabled ? "Key diaktifkan" : "Key dinonaktifkan");
  } catch (e) {
    toast(e.message);
    loadApiKeys();
  }
}

async function rotateWebhookSecret(id) {
  const ok = await confirmDialog("Rotate webhook secret?", "Webhook secret lama akan invalid. Pastikan service kamu siap pakai secret baru.");
  if (!ok) return;
  try {
    const res = await api(`/api/admin/api-keys/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ rotate_webhook_secret: true }),
    });
    if (res.webhook_secret) {
      // Reuse the show-once modal but only for the secret.
      showOnceCreatedKey({ plaintext: "(unchanged - api key tidak berubah)", webhook_secret: res.webhook_secret });
    }
    loadApiKeys();
  } catch (e) {
    toast(e.message);
  }
}

async function deleteApiKey(id) {
  const ok = await confirmDialog("Hapus API key?", "Inbox yang dibuat oleh key ini tetap ada sampai expired, tapi key tidak bisa lagi mengaksesnya. Lanjut?");
  if (!ok) return;
  try {
    await api(`/api/admin/api-keys/${id}`, { method: "DELETE" });
    toast("API key dihapus");
    loadApiKeys();
  } catch (e) {
    toast(e.message);
  }
}
