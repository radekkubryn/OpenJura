import { drinkLabel, drinkSVG, drinkTag, setDrinkProgress } from "./drinks.js";
import { t, ALERT_LEVEL } from "./i18n.js";
import { LOCALES, getLang, setLang, tr, trOpt, trServer, whenLabel } from "./tr.js";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** tr() as HTML: the text is escaped, then {placeholders} named in `html` get that markup. */
const trh = (key, params = {}, html = {}) => esc(tr(key, params)).replace(/\{(\w+)\}/g, (m, k) => html[k] ?? m);
/** A job's message in the panel language (coded by the server, or raw library text). */
const jobMsg = (j) => trServer(j?.code, j?.params, j?.message || "");
const expBadge = (title = "") => `<span class="badge exp"${title ? ` title="${esc(title)}"` : ""}>${esc(tr("common.experimental"))}</span>`;

/** Stroke icons for the UI chrome (profile emoji avatars are user content and stay as they are). */
const ICONS = {
  cup: '<path d="M5 8h11v5a5.5 5.5 0 0 1-11 0zM16 9h1.5a2.5 2.5 0 0 1 0 5H16M4 20h13"/>',
  menu: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  machine: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6M9 12h6v2a3 3 0 0 1-6 0z"/>',
  stats: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
  care: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  settings: '<path d="M4 7h8M18 7h2M4 17h2M12 17h8"/><circle cx="15" cy="7" r="2.5"/><circle cx="9" cy="17" r="2.5"/>',
  advanced: '<path d="M4 6l6 6-6 6M13 18h7"/>',
  more: '<circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16zM13.5 6.5l4 4"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0M16 5a3.2 3.2 0 0 1 0 6M18 14a6 6 0 0 1 3 6"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  warn: '<path d="M12 4l9 16H3zM12 10v4M12 17v.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  wifi: '<path d="M3 9a14 14 0 0 1 18 0M6 13a9 9 0 0 1 12 0M9.5 16.5a4 4 0 0 1 5 0M12 20v.5"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  box: '<path d="M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  term: '<path d="M4 6l6 6-6 6M13 18h7"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  power: '<path d="M12 4v8M7 7a7 7 0 1 0 10 0"/>',
  tablet: '<path d="M10.5 20.5a4.95 4.95 0 0 1-7-7l10-10a4.95 4.95 0 0 1 7 7z"/><path d="M8.5 8.5l7 7"/>',
  filter: '<path d="M8 3h8v18H8zM8 8h8M8 16h8"/>',
  drop: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>',
  milk: '<path d="M8 3h8v4l2 4v10H6V11l2-4zM6 13h12"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};
/** Maintenance processes: icons of the panel's own set (i18n.js keeps the emoji the step-by-step wizard still uses). */
const PROCESS_ICON = { cleaning: "tablet", filter_change: "filter", descale: "drop", cappu_rinse: "milk", cappu_clean: "care" };
/** The wizard's icon-only "Back" button. */
const backBtn = () => `<button type="button" class="btn ghost back-btn" data-act="back" aria-label="${esc(tr("setup.back"))}">${icon("back")}</button>`;
const icon = (name) => `<svg class="icon${name === "more" ? " fill" : ""}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

/** The panel is a phone app: dialogs are bottom sheets and the profile card is gone at every width (see styles.css, "Phone layout only"). */
const PHONE_UI = true;

const store = {
  get(k, d) {
    try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; }
  },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ }
  },
};

async function api(path, { method = "GET", body } = {}) {
  // Machine reads can wait for the dongle; long watch commands carry their own timeout.
  const ms = ((body?.timeout ?? 15) + 15) * 1000;
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      headers: method === "GET" ? {} : { "Content-Type": "application/json", "X-Jura-App": "1" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(ms),
    });
  } catch (e) {
    throw new Error(e.name === "TimeoutError" ? tr("api.timeout", { s: ms / 1000 }) : tr("api.offline", { detail: e.message }));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(trServer(data.code, data.params, data.error || `HTTP ${res.status}`));
    err.status = res.status;
    throw err;
  }
  return data;
}

function toast(msg, kind = "info", { action, onAction, ms = 4200 } = {}) {
  const el = document.createElement("div");
  el.className = `toast ${kind}${action ? " has-act" : ""}`;
  el.innerHTML = `${icon(kind === "error" ? "warn" : kind === "ok" ? "check" : "cup")}<p>${esc(msg)}</p>${action ? `<button type="button" class="toast-act">${esc(action)}</button>` : ""}`;
  $("#toasts").append(el);
  const gone = () => { el.classList.add("out"); setTimeout(() => el.remove(), 600); };
  const timer = setTimeout(gone, ms);
  if (action) $(".toast-act", el).onclick = () => { clearTimeout(timer); gone(); onAction?.(); };
}

/** "Usunięto … · Cofnij" for 6 s; `restore` puts the item back through the server. */
function undoToast(msg, restore) {
  toast(msg, "ok", {
    action: tr("undo.btn"),
    ms: 6000,
    onAction: async () => {
      try {
        await restore();
        await loadProfiles();
        render();
        toast(tr("undo.done"), "ok");
      } catch (e) { toast(e.message, "error"); }
    },
  });
}

function modal(html, { wide = false, sheet = false, onClose } = {}) {
  const wrap = document.createElement("div");
  wrap.className = `modal-wrap${sheet ? " sheet-wrap" : ""}`;
  wrap.innerHTML = `<div class="modal ${wide ? "wide" : ""}${sheet ? " sheet" : ""}" role="dialog" aria-modal="true">
    <button class="icon-btn close" aria-label="${esc(tr("common.close"))}">${icon("x")}</button>${html}</div>`;
  const close = () => {
    wrap.classList.add("out");
    setTimeout(() => wrap.remove(), 220);
    document.removeEventListener("keydown", onKey);
    onClose?.();
  };
  const onKey = (e) => e.key === "Escape" && close();
  wrap.addEventListener("click", (e) => e.target === wrap && close());
  $(".close", wrap).onclick = close;
  document.addEventListener("keydown", onKey);
  document.body.append(wrap);
  wrap.close = close;
  return wrap;
}

/** Explicit confirmation for anything with a physical effect on the machine. */
function confirmAction({ title, text, danger, icon: glyph = icon("warn"), cta = tr("common.execute"), ctaIcon = "", preview = "", extra = "", onConfirm }) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal(
      `<div class="confirm">
        ${preview ? `<div class="confirm-preview">${preview}</div>` : `<div class="confirm-icon">${glyph}</div>`}
        <h2>${esc(title)}</h2>
        ${text ? `<p class="muted">${text}</p>` : ""}
        ${extra}
        ${danger ? `<div class="danger-box"><strong>${esc(tr("common.attention"))}</strong><p>${esc(danger)}</p></div>` : ""}
        <label class="check"><input type="checkbox" id="ack"> <span>${esc(tr("common.ack"))}</span></label>
        <div class="row end">
          <button class="btn ghost" data-act="no">${esc(tr("common.cancel"))}</button>
          <button class="btn primary" data-act="yes" disabled>${ctaIcon}${esc(cta)}</button>
        </div>
      </div>`,
      { sheet: PHONE_UI, onClose: () => !done && resolve(false) },
    );
    const yes = $('[data-act="yes"]', m);
    $("#ack", m).onchange = (e) => (yes.disabled = !e.target.checked);
    $('[data-act="no"]', m).onclick = () => m.close();
    yes.onclick = () => { done = true; onConfirm?.(); resolve(true); m.close(); };
  });
}

/** A list of actions in a dialog (a bottom sheet on a phone). */
function actionSheet({ title, sub = "", items }) {
  const shown = items.filter(Boolean);
  const m = modal(
    `<div class="action-sheet"><h2>${esc(title)}</h2>${sub ? `<p class="muted small">${sub}</p>` : ""}
      <div class="sheet-list">${shown.map((it, i) => `<button type="button" class="sheet-item${it.danger ? " danger" : ""}" data-i="${i}">
        <span class="ico" aria-hidden="true">${it.icon}</span><span>${esc(it.label)}</span></button>`).join("")}</div></div>`,
    { sheet: true },
  );
  $$(".sheet-item", m).forEach((b) => (b.onclick = () => { m.close(); shown[b.dataset.i].run(); }));
  setTimeout(() => $(".sheet-item", m)?.focus(), 50);
  return m;
}

// ---------------------------------------------------------------------------
// state
// ---------------------------------------------------------------------------
const S = {
  meta: null,
  products: {},
  profiles: [],
  profileId: store.get("jura.profile", null),
  info: null,
  activeJob: null,
  // Last machine status the server has seen: alerts for the badge and the brew dialog.
  machine: { alerts: [], at: null },
  // Brew history (newest last), for "usual at this hour" on Moje kawy; null until loaded.
  history: null,
  // Coffees the server brews later (from /api/gateway), soonest first.
  schedules: [],
  // Server estimates (/api/meters): maintenance forecast and beans left; null until loaded.
  meters: null,
};

const profile = () => S.profiles.find((p) => p.id === S.profileId) ?? null;
const commandSpec = (name) => S.meta.commands.find((c) => c.name === name);

const strengthDots = (v) => {
  const n = Math.min(5, Math.ceil(Number(v) / 2));
  return `${"●".repeat(n)}${"○".repeat(5 - n)}`;
};

/** One short line for small cards: "●●●●○ · 60 ml · 16 s". */
function paramShort(productName, params = {}) {
  const prod = S.products[productName];
  if (!prod) return "";
  return prod.params
    .filter((p) => p.settable)
    .map((p) => {
      const v = params[p.kind] ?? p.default;
      if (p.kind === "coffee_strength") return strengthDots(v);
      if (p.kind === "temperature") return t.temp(v);
      return p.unit ? `${v} ${p.unit}` : String(v);
    })
    .slice(0, 3)
    .join(" · ");
}

function paramSummary(productName, params = {}, presel = []) {
  const prod = S.products[productName];
  if (!prod) return "";
  const chips = prod.params
    .filter((p) => p.settable)
    .map((p) => {
      const v = params[p.kind] ?? p.default;
      let label = v;
      if (p.kind === "temperature") label = t.temp(v);
      if (p.kind === "coffee_strength") label = strengthDots(v);
      if (p.unit) label = `${v} ${p.unit}`;
      return `<span class="chip" title="${esc(t.param(p.kind))}">${esc(t.param(p.kind))}: ${esc(label)}</span>`;
    });
  presel.forEach((p) => chips.push(`<span class="chip accent">${esc(t.presel(p))}</span>`));
  return chips.join("");
}

// ---------------------------------------------------------------------------
// "coffee ready" signal: sound, vibration, tab title (this device only)
// ---------------------------------------------------------------------------
/** System notifications need HTTPS, the panel runs on plain HTTP in the home network. */
const doneSignal = {
  ctx: null,
  title: null,
  sound: () => store.get("jura.doneSound", true),
  vibrate: () => store.get("jura.doneVibrate", true),
  /** iOS only plays Web Audio started from a tap: call this inside the click handler. */
  arm() {
    if (!this.sound()) return;
    try {
      this.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === "suspended") this.ctx.resume();
    } catch { this.ctx = null; }
  },
  chime() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const t0 = ctx.currentTime + 0.02;
    [[880, 0], [1175, 0.16], [1568, 0.32]].forEach(([f, at]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(0.25, t0 + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.38);
      o.connect(g).connect(ctx.destination);
      o.start(t0 + at);
      o.stop(t0 + at + 0.4);
    });
  },
  fire(name) {
    if (this.sound()) { try { this.chime(); } catch { /* no audio */ } }
    if (this.vibrate()) { try { navigator.vibrate?.([120, 60, 120]); } catch { /* not supported */ } }
    this.title ??= document.title;
    document.title = `☕ ${tr("signal.tab_title", { name })}`;
    const restore = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", restore);
      window.removeEventListener("focus", restore);
      setTimeout(() => { if (this.title != null) { document.title = this.title; this.title = null; } }, document.hasFocus() ? 6000 : 1500);
    };
    document.addEventListener("visibilitychange", restore);
    window.addEventListener("focus", restore);
    restore();
  },
};

function signalPanel() {
  const row = (key, on, label, sub) => `<label class="switch-row"><span class="grow"><span>${esc(tr(label))}</span>
      <span class="muted small">${esc(tr(sub))}</span></span>
      <input type="checkbox" role="switch" data-signal="${key}" ${on ? "checked" : ""}></label>`;
  return `<article class="panel signal-panel"><h3>${esc(tr("signal.title"))}</h3>
    <p class="muted small">${esc(tr("signal.text"))}</p>
    ${row("jura.doneSound", doneSignal.sound(), "signal.sound", "signal.sound_sub")}
    ${row("jura.doneVibrate", doneSignal.vibrate(), "signal.vibrate", "signal.vibrate_sub")}</article>`;
}

function bindSignal(el) {
  $$("[data-signal]", el).forEach((c) => (c.onchange = () => {
    store.set(c.dataset.signal, c.checked);
    // Switching the sound on is a tap: unlock audio and play a sample.
    if (c.dataset.signal === "jura.doneSound" && c.checked) { doneSignal.arm(); setTimeout(() => doneSignal.chime(), 60); }
  }));
}

// ---------------------------------------------------------------------------
// brewing
// ---------------------------------------------------------------------------
const ALERT_SEVERE = (a) => ["bad", "warn"].includes(ALERT_LEVEL(a));

/** Machine alerts worth reading before a brew, from the last status the server saw. */
function brewWarnings(product) {
  const m = S.machine;
  if (!m?.at) return "";
  const list = (m.alerts || []).filter(ALERT_SEVERE);
  const blocked = (m.blocked_products || []).includes(product);
  if (!list.length && !blocked) return "";
  const age = m.age == null ? null : Math.round(m.age / 60);
  return `<div class="warn-box"><strong>${esc(tr(blocked ? "brew.warn_blocked" : "brew.warn_reports"))}</strong>
    <ul>${list.map((a) => `<li class="${ALERT_LEVEL(a)}">${esc(t.alert(a))}</li>`).join("")}</ul>
    <p>${esc(age == null || age < 1 ? tr("brew.state_fresh") : tr("brew.state_age", { n: age }))} ${esc(tr("brew.check_machine"))}</p></div>`;
}

async function brew({ product, params = {}, preselections = [], title, profile_id, drink_id }) {
  if (S.activeJob) return toast(tr("brew.busy"), "error");
  if (!S.meta.paired) return openPairDialog({ reason: tr("brew.pair_first") });
  const prod = S.products[product];
  const ok = await confirmAction({
    title: tr("brew.confirm_title", { name: title || drinkLabel(product) }),
    text: `<div class="chips center">${paramSummary(product, params, preselections)}</div>
           <p class="muted small">${esc(tr("brew.place_cup", { target: S.meta.mode === "simulator" ? tr("brew.simulator_target") : S.meta.address }))}</p>`,
    preview: drinkSVG(product, prod, params, { preselections }),
    extra: brewWarnings(product),
    cta: tr("brew.cta"),
    ctaIcon: icon("cup"),
    onConfirm: () => doneSignal.arm(),
  });
  if (!ok) return;
  try {
    const job = await api("brew", {
      method: "POST",
      body: { product, params, preselections, title, profile_id, drink_id, confirm: true },
    });
    followJob(job, { product, params, preselections, title });
  } catch (e) {
    toast(e.message, "error");
  }
}

/** Brew overlay for one job. `onEnd(job)` (an order) runs once the job ends, after the overlay closes itself. */
function followJob(job, drink, { onEnd } = {}) {
  S.activeJob = job.id;
  const prod = S.products[drink.product];
  const ov = document.createElement("div");
  ov.className = "brew-overlay";
  ov.innerHTML = `
    <div class="brew-card">
      <div class="brew-visual">${drinkSVG(drink.product, prod, drink.params, { preselections: drink.preselections, progress: 0.02, animate: false })}
        <div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="54" class="ring-bg"/><circle cx="60" cy="60" r="54" class="ring-fg" pathLength="100"/></svg></div>
      </div>
      <h2>${esc(drink.title || drinkLabel(drink.product))}</h2>
      <p class="brew-state">${esc(tr("brew.connecting"))}</p>
      <p class="brew-pct">0%</p>
      <div class="brew-log"></div>
      <div class="row center">
        <button class="btn danger" data-act="cancel">⏹ ${esc(tr("common.stop"))}</button>
        <button class="btn ghost hidden" data-act="close">${esc(tr("common.close"))}</button>
      </div>
    </div>`;
  document.body.append(ov);
  const svg = $(".drink-svg", ov);
  const ring = $(".ring-fg", ov);
  let stepIdx = 0;
  let lastState = "";
  $('[data-act="cancel"]', ov).onclick = async () => {
    try {
      await api(`jobs/${job.id}/cancel`, { method: "POST" });
      $(".brew-state", ov).textContent = tr("common.stopping");
    } catch (e) { toast(e.message, "error"); }
  };
  $('[data-act="close"]', ov).onclick = () => { ov.classList.add("out"); setTimeout(() => ov.remove(), 300); };

  (async () => {
    let cur = job;
    for (;;) {
      const last = cur.last;
      if (last) {
        if (last.state !== lastState) {
          lastState = last.state;
          stepIdx += 1;
          $(".brew-log", ov).insertAdjacentHTML("beforeend", `<span class="step">${esc(t.state(last.state))}</span>`);
        }
        $(".brew-state", ov).textContent = t.state(last.state);
        const frac = last.complete ? 1 : last.fraction ?? (last.percent != null ? last.percent / 100 : null);
        const shown = frac != null ? frac : Math.min(0.9, 0.1 + stepIdx * 0.12);
        setDrinkProgress(svg, shown, prod, drink.params, drink.product);
        ring.style.strokeDashoffset = String(100 - shown * 100);
        $(".brew-pct", ov).textContent = `${Math.round(shown * 100)}%`;
      } else if (cur.message) {
        $(".brew-state", ov).textContent = jobMsg(cur);
      }
      if (["done", "cancelled", "error"].includes(cur.state)) break;
      await sleep(700);
      try { cur = await api(`jobs/${job.id}`); } catch { /* transient */ }
    }
    S.activeJob = null;
    ov.classList.add(cur.state);
    $('[data-act="cancel"]', ov).classList.add("hidden");
    $('[data-act="close"]', ov).classList.remove("hidden");
    if (cur.state === "done") {
      setDrinkProgress(svg, 1, prod, drink.params, drink.product);
      ring.style.strokeDashoffset = "0";
      $(".brew-pct", ov).textContent = "100%";
      $(".brew-state", ov).textContent = jobMsg(cur);
      ov.classList.add("celebrate");
      doneSignal.fire(drink.title || drinkLabel(drink.product));
      if (!onEnd) toast(tr("brew.ready_toast", { name: drink.title || drinkLabel(drink.product) }), "ok");
    } else {
      $(".brew-state", ov).textContent = jobMsg(cur) || cur.state;
      if (!onEnd) toast(jobMsg(cur) || tr("brew.interrupted"), cur.state === "error" ? "error" : "info");
    }
    await Promise.all([loadProfiles(), loadHistory()]);
    if (location.hash.startsWith("#/profile")) render();
    if (onEnd) {
      await sleep(cur.state === "done" ? 1300 : 500);
      ov.classList.add("out");
      setTimeout(() => ov.remove(), 300);
      onEnd(cur);
    }
  })();
}

// ---------------------------------------------------------------------------
// order: coffees for guests, brewed one after another with a cup prompt between them
// ---------------------------------------------------------------------------
const ORDER_KEY = "jura.order";
const ORDER_EMPTY = () => ({ items: [], running: false, done: 0, made: 0, pending: null });
/*
 * items: [{key, product, params, preselections, title, owner, guest, qty}], brewed from the top.
 * running: started and not ended; done: coffees made or skipped since the start; made: only those made.
 * pending: {job, key} of the brew in flight, so a reload can still settle it.
 * Lives in this browser only (localStorage). Every brew is one explicit tap:
 * "Start" for the first coffee, "Cup placed" for each next one.
 */
S.order = (() => {
  const o = { ...ORDER_EMPTY(), ...store.get(ORDER_KEY, {}) };
  if (!Array.isArray(o.items)) o.items = [];
  o.items = o.items.filter((it) => it && it.product && it.qty > 0);
  return o;
})();

const orderLeft = () => S.order.items.reduce((n, it) => n + it.qty, 0);
const orderTarget = () => (S.meta.mode === "simulator" ? tr("brew.simulator_target") : S.meta.address);
const orderTitle = (it) => (it.guest ? `${it.title} – ${it.guest}` : it.title);
const orderFromDrink = (p, d) => ({
  key: `d:${d.id}`, product: d.product, params: d.params || {}, preselections: d.preselections || [], title: d.title, owner: p.id,
});
const orderFromProduct = (name) => ({ key: `p:${name}`, product: name, params: {}, preselections: [], title: drinkLabel(name), owner: null });

function storeOrder() {
  store.set(ORDER_KEY, S.order);
  renderOrderFab();
}

/** One more of this coffee: the same drink adds to its row's count instead of a new row. */
function addToOrder(entry) {
  const it = S.order.items.find((x) => x.key === entry.key);
  if (it) it.qty += 1;
  else S.order.items.push({ ...entry, guest: "", qty: 1 });
  storeOrder();
  const fab = $("#order-fab");
  if (fab) { fab.classList.remove("bump"); void fab.offsetWidth; fab.classList.add("bump"); }
}

/** One coffee of the row `key` is behind us: made, or skipped (`made` false). */
function orderConsume(key, made = true) {
  const idx = Math.max(0, S.order.items.findIndex((x) => x.key === key));
  const it = S.order.items[idx];
  if (!it) return;
  it.qty -= 1;
  if (it.qty <= 0) S.order.items.splice(idx, 1);
  S.order.done += 1;
  if (made) S.order.made = (S.order.made || 0) + 1;
  storeOrder();
}

function renderOrderFab() {
  const n = orderLeft();
  document.body.classList.toggle("has-order", n > 0);
  let fab = $("#order-fab");
  if (!n) { fab?.remove(); return; }
  if (!fab) {
    fab = document.createElement("button");
    fab.id = "order-fab";
    fab.type = "button";
    fab.className = "order-fab";
    fab.onclick = () => (S.order.running && !S.activeJob ? orderNextPrompt() : openOrder());
    document.body.append(fab);
  }
  const label = tr(S.order.running ? "order.fab_running" : "order.fab");
  fab.innerHTML = `${icon("receipt")}<span>${esc(label)}</span><b>${n}</b>`;
  fab.setAttribute("aria-label", `${label}: ${coffees(n)}`);
}

function orderRow(it, i) {
  const owner = it.owner ? S.profiles.find((p) => p.id === it.owner) : null;
  return `<li class="order-row" data-i="${i}">
    <div class="order-art">${drinkSVG(it.product, S.products[it.product], it.params, { preselections: it.preselections, animate: false })}</div>
    <div class="order-info">
      <strong>${esc(it.title)}</strong>
      <span class="muted small">${owner ? `${esc(owner.emoji)} ${esc(owner.name)} · ` : ""}${esc(paramShort(it.product, it.params))}</span>
      <input class="order-guest" type="text" maxlength="40" value="${esc(it.guest)}" placeholder="${esc(tr("order.guest_ph"))}" aria-label="${esc(tr("order.guest_aria", { title: it.title }))}">
    </div>
    <div class="qty">
      <button type="button" class="icon-btn" data-act="less" aria-label="${esc(tr(it.qty > 1 ? "order.less" : "order.remove", { title: it.title }))}">${it.qty > 1 ? "−" : icon("trash")}</button>
      <b aria-live="polite">${it.qty}</b>
      <button type="button" class="icon-btn" data-act="more" aria-label="${esc(tr("order.more", { title: it.title }))}">${icon("plus")}</button>
    </div>
  </li>`;
}

/** The order list, and the picker that adds coffees from the menu and every household member. */
function openOrder({ pick = false } = {}) {
  $(".order-wrap")?.close();
  const m = modal(`<div class="order"></div>`, { sheet: true });
  m.classList.add("order-wrap");
  const box = $(".order", m);

  function drawList() {
    const items = S.order.items;
    const n = orderLeft();
    const running = S.order.running;
    box.innerHTML = `<h2>${esc(tr("order.title"))}</h2>
      ${running ? `<p class="muted small">${esc(tr("order.progress", { done: S.order.done, total: S.order.done + n }))}</p>` : ""}
      ${items.length ? `<ul class="order-list">${items.map(orderRow).join("")}</ul>` : `<p class="muted order-empty">${esc(tr("order.empty"))}</p>`}
      <button type="button" class="btn ghost order-addmore" data-act="pick">${icon("plus")}${esc(tr("order.add_more"))}</button>
      ${n ? `${brewWarnings(items[0].product)}<p class="muted small order-hint">${esc(tr(running ? "order.resume_hint" : "order.start_hint", { target: orderTarget() }))}</p>` : ""}
      <div class="row end order-foot">
        ${n ? `<button type="button" class="btn ghost" data-act="clear">${esc(tr("order.clear"))}</button>
          <button type="button" class="btn primary" data-act="start">▶ ${esc(tr(running ? "order.resume" : "order.start"))} · ${esc(coffees(n))}</button>` : ""}
      </div>`;
    $('[data-act="pick"]', box).onclick = () => drawPick();
    $$(".order-row", box).forEach((row) => {
      const it = items[Number(row.dataset.i)];
      $(".order-guest", row).oninput = (e) => { it.guest = e.target.value.trim(); store.set(ORDER_KEY, S.order); };
      $('[data-act="more"]', row).onclick = () => { it.qty += 1; storeOrder(); drawList(); };
      $('[data-act="less"]', row).onclick = () => {
        it.qty -= 1;
        if (it.qty <= 0) items.splice(items.indexOf(it), 1);
        if (!orderLeft()) Object.assign(S.order, ORDER_EMPTY());
        storeOrder();
        drawList();
      };
    });
    $('[data-act="clear"]', box)?.addEventListener("click", () => { S.order = ORDER_EMPTY(); storeOrder(); drawList(); });
    $('[data-act="start"]', box)?.addEventListener("click", () => {
      m.close();
      if (running) return orderNextPrompt();
      Object.assign(S.order, { running: true, done: 0, made: 0 });
      storeOrder();
      orderBrew();
    });
  }

  function drawPick() {
    const entries = new Map();
    const qtyOf = (key) => S.order.items.find((x) => x.key === key)?.qty || 0;
    const tile = (e) => {
      entries.set(e.key, e);
      const n = qtyOf(e.key);
      return `<button type="button" class="pick" data-key="${esc(e.key)}">
        <span class="pick-art">${drinkSVG(e.product, S.products[e.product], e.params, { preselections: e.preselections, animate: false })}</span>
        <span class="pick-title">${esc(e.title)}</span><b class="pick-n${n ? "" : " hidden"}">${n}</b></button>`;
    };
    // The current profile first, then the other household members, then the machine's menu.
    const people = [...S.profiles].sort((a, b) => (b.id === S.profileId) - (a.id === S.profileId)).filter((p) => p.drinks.length);
    box.innerHTML = `<div class="row pick-top"><button type="button" class="btn ghost tiny" data-act="back">${icon("back")}${esc(tr("order.back"))}</button>
        <span class="muted small pick-count">${esc(coffees(orderLeft()))}</span></div>
      <h2>${esc(tr("order.pick_title"))}</h2>
      <p class="muted small">${esc(tr("order.pick_hint"))}</p>
      ${people.map((p) => `<h3 class="pick-head">${esc(p.emoji)} ${esc(p.name)}</h3>
        <div class="pick-grid">${p.drinks.map((d) => tile(orderFromDrink(p, d))).join("")}</div>`).join("")}
      <h3 class="pick-head">${esc(tr("order.pick_menu"))}</h3>
      <div class="pick-grid">${Object.keys(S.products).map((n) => tile(orderFromProduct(n))).join("")}</div>
      <div class="pick-done"><button type="button" class="btn primary" data-act="done">${icon("check")}${esc(tr("order.pick_done"))} · <span class="pick-count">${esc(coffees(orderLeft()))}</span></button></div>`;
    $$('[data-act="back"], [data-act="done"]', box).forEach((b) => (b.onclick = () => drawList()));
    $$(".pick", box).forEach((b) => (b.onclick = () => {
      addToOrder(entries.get(b.dataset.key));
      const badge = $(".pick-n", b);
      badge.textContent = qtyOf(b.dataset.key);
      badge.classList.remove("hidden", "bump");
      void badge.offsetWidth;
      badge.classList.add("bump");
      $$(".pick-count", box).forEach((c) => (c.textContent = coffees(orderLeft())));
    }));
  }

  if (pick) drawPick(); else drawList();
}

/** Send the coffee of row `key` (default: the top row). Called only from an explicit tap. */
async function orderBrew(key = null) {
  const it = (key && S.order.items.find((x) => x.key === key)) || S.order.items[0];
  if (!it) return finishOrder();
  if (!S.meta.paired) return openPairDialog({ reason: tr("brew.pair_first") });
  if (S.activeJob) return orderFail(it, tr("brew.busy"));
  doneSignal.arm();
  const title = orderTitle(it);
  const drink = { product: it.product, params: it.params, preselections: it.preselections, title };
  try {
    // Guests' coffees go to the history without a profile, so a member's stats stay theirs.
    const job = await api("brew", {
      method: "POST",
      body: { product: it.product, params: it.params, preselections: it.preselections, title, profile_id: null, drink_id: null, confirm: true },
    });
    S.order.pending = { job: job.id, key: it.key };
    storeOrder();
    followJob(job, drink, { onEnd: orderJobEnded });
  } catch (e) {
    orderFail(it, e.message);
  }
}

function orderJobEnded(job) {
  const key = S.order.pending?.key;
  S.order.pending = null;
  if (job.state === "done") {
    orderConsume(key);
    return orderNextPrompt();
  }
  storeOrder();
  const it = S.order.items.find((x) => x.key === key) || S.order.items[0];
  if (!it) return finishOrder();
  orderFail(it, jobMsg(job) || tr("brew.interrupted"));
}

/** Between two coffees: wait until the next cup stands under the spout. */
function orderNextPrompt() {
  const it = S.order.items[0];
  if (!it) return finishOrder();
  $(".order-wrap")?.close();
  const total = S.order.done + orderLeft();
  const m = modal(`<div class="confirm order-cup">
      <div class="confirm-preview">${drinkSVG(it.product, S.products[it.product], it.params, { preselections: it.preselections })}</div>
      <span class="kicker">${esc(tr("order.cup_title", { i: S.order.done + 1, n: total }))}</span>
      <h2>${esc(it.title)}</h2>
      ${it.guest ? `<p class="order-for">${esc(tr("order.for", { name: it.guest }))}</p>` : ""}
      <div class="chips center">${paramSummary(it.product, it.params, it.preselections)}</div>
      <p class="order-cup-ask">${esc(tr("order.cup_ask"))}</p>
      <p class="muted small">${esc(tr("order.cup_text", { target: orderTarget() }))}</p>
      ${brewWarnings(it.product)}
      <button type="button" class="btn primary order-go" data-act="go">${icon("cup")}${esc(tr("order.cup_go"))}</button>
      <div class="row center wrap order-cup-more">
        <button type="button" class="btn ghost" data-act="list">${icon("receipt")}${esc(tr("order.show_list"))}</button>
        <button type="button" class="btn ghost" data-act="skip">⏭ ${esc(tr("order.skip"))}</button>
        <button type="button" class="btn danger ghost" data-act="end">${esc(tr("order.end"))}</button>
      </div>
    </div>`);
  $('[data-act="go"]', m).onclick = () => { m.close(); orderBrew(it.key); };
  $('[data-act="list"]', m).onclick = () => { m.close(); openOrder(); };
  $('[data-act="skip"]', m).onclick = () => { m.close(); orderConsume(it.key, false); orderNextPrompt(); };
  $('[data-act="end"]', m).onclick = () => { m.close(); endOrder(); };
  setTimeout(() => $('[data-act="go"]', m)?.focus(), 50);
}

/** A coffee of the order did not come out: retry it, skip it or end the order. */
function orderFail(it, message) {
  const total = S.order.done + orderLeft();
  const m = modal(`<div class="confirm order-fail">
      <div class="confirm-icon">${icon("warn")}</div>
      <span class="kicker">${esc(tr("order.cup_title", { i: S.order.done + 1, n: total }))}</span>
      <h2>${esc(tr("order.fail_title", { name: orderTitle(it) }))}</h2>
      <div class="warn-box"><p>${esc(message)}</p></div>
      <p class="muted small">${esc(tr("order.fail_text"))}</p>
      <button type="button" class="btn primary order-go" data-act="retry">${icon("refresh")}${esc(tr("order.retry"))}</button>
      <div class="row center wrap order-cup-more">
        <button type="button" class="btn ghost" data-act="skip">⏭ ${esc(tr("order.skip"))}</button>
        <button type="button" class="btn danger ghost" data-act="end">${esc(tr("order.end"))}</button>
      </div>
    </div>`);
  $('[data-act="retry"]', m).onclick = () => { m.close(); orderBrew(it.key); };
  $('[data-act="skip"]', m).onclick = () => { m.close(); orderConsume(it.key, false); orderNextPrompt(); };
  $('[data-act="end"]', m).onclick = () => { m.close(); endOrder(); };
}

function finishOrder() {
  const made = S.order.made || 0;
  S.order = ORDER_EMPTY();
  storeOrder();
  if (made) toast(tr("order.done_toast", { coffees: coffees(made) }), "ok");
}

/** Stop the order; coffees not made yet stay on the list for later. */
function endOrder() {
  const left = orderLeft();
  Object.assign(S.order, { running: false, done: 0, made: 0, pending: null });
  if (!left) S.order = ORDER_EMPTY();
  storeOrder();
  if (left) toast(tr("order.ended_toast", { coffees: coffees(left) }));
}

/** After a reload: the order's last brew ended while the page was away. */
async function settleOrderJob() {
  const pend = S.order.pending;
  if (!pend) return;
  try {
    const job = await api(`jobs/${pend.job}`);
    if (["done", "cancelled", "error"].includes(job.state)) orderJobEnded(job);
  } catch {
    // The server restarted and forgot the job: its outcome is unknown, the coffee stays on the list.
    S.order.pending = null;
    storeOrder();
  }
}

// ---------------------------------------------------------------------------
// drink editor
// ---------------------------------------------------------------------------
function paramControl(p, value) {
  const label = `<div class="param-head"><span>${esc(t.param(p.kind))}</span>${
    p.live_verified ? "" : `<span class="badge exp" title="${esc(tr("editor.param_unverified"))}">${esc(tr("common.experimental_param"))}</span>`
  }<output data-out="${p.kind}"></output></div>`;
  if (p.kind === "coffee_strength") {
    return `<div class="param" data-kind="${p.kind}">${label}
      <div class="beans">${p.choices.map((c) => `<button type="button" class="bean ${Number(c.name) <= Number(value) ? "on" : ""}" data-val="${c.name}" title="${c.name}" aria-label="${esc(t.param(p.kind))} ${c.name}">
        <svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="7" ry="10" transform="rotate(30 12 12)"/><path d="M8 5 C14 10 10 14 16 19" /></svg></button>`).join("")}</div></div>`;
  }
  if (p.choices?.length) {
    return `<div class="param" data-kind="${p.kind}">${label}
      <div class="seg">${p.choices.map((c) => `<button type="button" class="${String(c.name) === String(value) ? "on" : ""}" data-val="${esc(c.name)}">${esc(p.kind === "temperature" ? t.temp(c.name) : c.name)}</button>`).join("")}</div></div>`;
  }
  return `<div class="param" data-kind="${p.kind}">${label}
    <input type="range" min="${p.minimum}" max="${p.maximum}" step="${p.step || 1}" value="${value}">
    <div class="range-scale"><span>${p.minimum} ${p.unit ?? ""}</span><span>${p.maximum} ${p.unit ?? ""}</span></div></div>`;
}

function openEditor({ drink = null, productName = null } = {}) {
  const prof = profile();
  const names = Object.keys(S.products);
  const state = {
    product: drink?.product ?? productName ?? names[0],
    params: { ...(drink?.params ?? {}) },
    preselections: [...(drink?.preselections ?? [])],
    title: drink?.title ?? "",
    note: drink?.note ?? "",
  };
  const m = modal(
    `<div class="editor">
      <header><h2>${esc(tr(drink ? "editor.edit_title" : "editor.new_title"))}${prof ? ` <span class="muted">${esc(tr("editor.for", { who: `${prof.emoji} ${prof.name}` }))}</span>` : ""}</h2></header>
      <div class="carousel">${names
        .map((n) => `<button type="button" class="tile ${n === state.product ? "on" : ""}" data-product="${n}">
          ${drinkSVG(n, S.products[n], {}, { animate: false })}<span>${esc(drinkLabel(n))}</span></button>`)
        .join("")}</div>
      <div class="editor-body">
        <div class="preview"><div class="preview-svg"></div><div class="preview-name"></div><div class="chips center preview-chips"></div></div>
        <form class="controls" autocomplete="off">
          <label class="field"><span>${esc(tr("editor.name"))}</span><input name="title" maxlength="40" placeholder="${esc(tr("editor.name_ph"))}"></label>
          <div class="params"></div>
          <div class="presel"></div>
          <label class="field"><span>${esc(tr("editor.note"))}</span><input name="note" maxlength="140" placeholder="${esc(tr("editor.note_ph"))}"></label>
          <div class="row end">
            <button type="button" class="btn ghost" data-act="brew">${icon("cup")}${esc(tr("editor.brew_nosave"))}</button>
            ${prof ? `<button type="submit" class="btn primary">${esc(tr(drink ? "editor.save_changes" : "editor.add_to_profile"))}</button>` : ""}
          </div>
        </form>
      </div>
    </div>`,
    { wide: true },
  );
  $(".modal", m).classList.add("full");
  const form = $("form", m);
  form.title.value = state.title;
  form.note.value = state.note;

  const renderPreview = () => {
    const prod = S.products[state.product];
    $(".preview-svg", m).innerHTML = drinkSVG(state.product, prod, state.params, { preselections: state.preselections });
    $(".preview-name", m).textContent = form.title.value || drinkLabel(state.product);
    $(".preview-chips", m).innerHTML = paramSummary(state.product, state.params, state.preselections);
  };
  const renderControls = () => {
    const prod = S.products[state.product];
    // drop params the new product doesn't have
    const kinds = new Set(prod.params.map((p) => p.kind));
    Object.keys(state.params).forEach((k) => !kinds.has(k) && delete state.params[k]);
    state.preselections = state.preselections.filter((p) => prod.preselections.includes(p));
    $(".params", m).innerHTML = prod.params
      .filter((p) => p.settable)
      .map((p) => paramControl(p, state.params[p.kind] ?? p.default))
      .join("");
    $(".presel", m).innerHTML = prod.preselections.length
      ? `<div class="param-head"><span>${esc(tr("editor.options"))}</span>${expBadge(tr("editor.options_unverified"))}</div><div class="toggles">${prod.preselections
          .map((p) => `<button type="button" class="toggle ${state.preselections.includes(p) ? "on" : ""}" data-presel="${p}">${esc(t.presel(p))}</button>`)
          .join("")}</div>`
      : "";
    $$(".param", m).forEach((el) => {
      const kind = el.dataset.kind;
      const out = $(`[data-out="${kind}"]`, el);
      const def = prod.params.find((p) => p.kind === kind);
      const show = (v) => (out.textContent = def.unit ? `${v} ${def.unit}` : kind === "temperature" ? t.temp(v) : v);
      show(state.params[kind] ?? def.default);
      const range = $("input[type=range]", el);
      if (range) range.oninput = () => { state.params[kind] = Number(range.value); show(range.value); renderPreview(); };
      $$("button[data-val]", el).forEach((b) => (b.onclick = () => {
        state.params[kind] = b.dataset.val;
        $$("button[data-val]", el).forEach((x) =>
          x.classList.toggle("on", kind === "coffee_strength" ? Number(x.dataset.val) <= Number(b.dataset.val) : x === b));
        show(b.dataset.val);
        renderPreview();
      }));
    });
    $$("[data-presel]", m).forEach((b) => (b.onclick = () => {
      const p = b.dataset.presel;
      state.preselections = state.preselections.includes(p)
        ? state.preselections.filter((x) => x !== p)
        : [...state.preselections, p];
      b.classList.toggle("on");
      renderPreview();
    }));
    renderPreview();
  };

  $$(".tile", m).forEach((tile) => (tile.onclick = () => {
    state.product = tile.dataset.product;
    $$(".tile", m).forEach((x) => x.classList.toggle("on", x === tile));
    renderControls();
  }));
  form.title.oninput = renderPreview;
  $(".tile.on", m)?.scrollIntoView({ inline: "center", block: "nearest" });
  renderControls();

  const payload = () => ({
    title: form.title.value.trim() || drinkLabel(state.product),
    note: form.note.value.trim(),
    product: state.product,
    params: state.params,
    preselections: state.preselections,
  });
  $('[data-act="brew"]', m).onclick = () => { const d = payload(); m.close(); brew({ ...d, profile_id: prof?.id }); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    try {
      if (drink) await api(`profiles/${prof.id}/drinks/${drink.id}`, { method: "PUT", body: payload() });
      else await api(`profiles/${prof.id}/drinks`, { method: "POST", body: payload() });
      toast(tr(drink ? "editor.saved" : "editor.added"), "ok");
      m.close();
      await loadProfiles();
      render();
    } catch (err) { toast(err.message, "error"); }
  };
}

// ---------------------------------------------------------------------------
// pairing (first run on a new device, or re-pairing)
// ---------------------------------------------------------------------------
const PAIR_SECONDS = 120;

function pairCTA(title = tr("pair.cta_title")) {
  return `<article class="panel pair-cta">
      <div class="pair-icon" aria-hidden="true">${icon("link")}</div>
      <div class="grow"><h3>${esc(title)}</h3>
        <p class="muted small">${esc(tr("pair.cta_text"))}</p></div>
      <button class="btn primary" data-act="pair-open">${icon("link")}${esc(tr("pair.button"))}</button>
    </article>`;
}

function bindPairButtons(root) {
  $$('[data-act="pair-open"]', root).forEach((b) => (b.onclick = () => openPairDialog()));
  $$('[data-act="setup-open"]', root).forEach((b) => (b.onclick = () => openSetupWizard()));
  $$('[data-act="setup-toggle"]', root).forEach((b) => (b.onclick = () => {
    store.set(SETUP_ON, !wizardOn());
    toast(tr(wizardOn() ? "setup.toggled_on" : "setup.toggled_off"), "info");
    render();
  }));
}

function openPairDialog({ job = null, reason = "" } = {}) {
  if (!S.meta.can_pair) return toast(tr("pair.sim_no_pair"), "info");
  let flow;
  const m = modal(`<div class="pair-host"></div>`, { sheet: true, onClose: () => flow?.stop() });
  flow = mountPairing($(".pair-host", m), { job, reason, onFinish: () => m.close() });
}

/**
 * Pick a machine on the network, start pairing and follow the job until it ends.
 * Renders into `root` (the pair dialog or a step of the setup wizard) and returns
 * `stop()`, which cancels a pairing still waiting on the machine: closing the host
 * mid-wait must free the machine, not leave the job holding it.
 */
function mountPairing(root, { job = null, reason = "", onFinish, onState, inWizard = false, address = "", autostart = false } = {}) {
  let polling = false;
  let jobId = null;
  root.innerHTML = `<div class="pair">
      <div class="pair-step" data-step="pick">
        ${inWizard ? "" : `<div class="pair-icon big" aria-hidden="true">${icon("link")}</div>
        <h2>${esc(tr(S.meta.paired ? "pair.title_again" : "pair.title"))}</h2>`}
        <p class="muted">${esc(reason || tr("pair.intro"))}</p>
        ${S.meta.paired && !inWizard ? `<div class="danger-box"><strong>${esc(tr("common.attention"))}</strong><p>${esc(tr("pair.replace_warning", { label: S.meta.label }))}</p></div>` : ""}
        <div class="row pair-scan"><button type="button" class="btn ghost" data-act="scan">${icon("search")}${esc(tr("pair.scan"))}</button><span class="muted small scan-note"></span></div>
        <div class="machine-list"></div>
        <p class="pair-or"><span>${esc(tr("pair.or_manual"))}</span></p>
        <form class="pair-form" autocomplete="off">
          <label class="field"><span>${esc(tr("pair.address"))}</span><input name="address" required inputmode="decimal" placeholder="${esc(tr("pair.address_ph"))}" value="${esc(address || store.get("jura.pairAddress", ""))}"></label>
          <label class="field"><span>${esc(tr("pair.pin"))}</span><input name="pin" maxlength="16" placeholder="${esc(tr("pair.pin_ph"))}"></label>
          <div class="row end"><button type="submit" class="btn primary">${icon("link")}${esc(tr("pair.submit"))}</button></div>
        </form>
      </div>
      <div class="pair-step hidden" data-step="wait">
        <div class="pair-wait" aria-hidden="true"><span class="pair-pulse"></span><span class="pair-icon big">${icon("machine")}</span></div>
        <h2>${esc(tr("pair.press_ok"))}</h2>
        <p class="muted pair-msg">${esc(tr("pair.connecting"))}</p>
        <p class="pair-count"></p>
        <div class="row center"><button type="button" class="btn ghost" data-act="cancel">${esc(tr("common.cancel"))}</button></div>
      </div>
      <div class="pair-step hidden" data-step="end">
        <div class="pair-icon big pair-end-icon" aria-hidden="true"></div>
        <h2 class="pair-end-title"></h2>
        <p class="muted pair-end-msg"></p>
        <div class="row center"><button type="button" class="btn ghost hidden" data-act="retry">${esc(tr("pair.retry"))}</button><button type="button" class="btn primary" data-act="finish">${esc(tr(inWizard ? "setup.next" : "common.done"))}</button></div>
      </div>
    </div>`;

  const show = (step) => {
    $$(".pair-step", root).forEach((el) => el.classList.toggle("hidden", el.dataset.step !== step));
    onState?.(step);
  };
  const form = $(".pair-form", root);

  $('[data-act="scan"]', root).onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    $(".scan-note", root).textContent = tr("pair.scanning");
    $(".machine-list", root).innerHTML = "";
    try {
      const res = await api("pair/discover", { method: "POST" });
      $(".scan-note", root).textContent = (res.warning && trServer(res.warning_code, res.warning_params, res.warning))
        || (res.machines.length ? tr("pair.found", { n: res.machines.length }) : tr("pair.none_found"));
      $(".machine-list", root).innerHTML = res.machines.map((x) => `<button type="button" class="machine-pick" data-address="${esc(x.address)}">
          <span class="pair-icon" aria-hidden="true">${icon("machine")}</span><span class="grow"><strong>${esc(x.name || "Jura")}</strong><span class="muted small">${esc(x.address)}${x.fw ? ` · ${esc(x.fw)}` : ""}</span></span></button>`).join("");
      $$(".machine-pick", root).forEach((b) => (b.onclick = () => {
        form.address.value = b.dataset.address;
        $$(".machine-pick", root).forEach((x) => x.classList.toggle("on", x === b));
      }));
    } catch (err) {
      $(".scan-note", root).textContent = err.message;
    } finally { btn.disabled = false; }
  };

  let result = null;
  const finish = async (cur) => {
    polling = false;
    result = cur;
    show("end");
    const ok = cur.state === "done";
    $(".pair-end-icon", root).innerHTML = icon(ok ? "check" : cur.state === "cancelled" ? "stop" : "warn");
    $(".pair-end-title", root).textContent = tr(ok ? "pair.ok_title" : cur.state === "cancelled" ? "pair.cancelled_title" : "pair.fail_title");
    $(".pair-end-msg", root).textContent = jobMsg(cur);
    $('[data-act="retry"]', root).classList.toggle("hidden", ok);
    // In the wizard a failed pairing offers "Try again" (and the wizard's own Back), not "Next".
    $('[data-act="finish"]', root).classList.toggle("hidden", inWizard && !ok);
    if (ok) {
      toast(tr("pair.ok_toast"), "ok");
      await reloadMeta();
      render();
      pollGateway();
    }
  };

  const follow = async (start) => {
    show("wait");
    polling = true;
    // Use the server's elapsed time: a phone's clock can differ from the computer's.
    const t0 = Date.now() - Math.max(0, (start.elapsed || 0) * 1000);
    let cur = start;
    while (polling) {
      $(".pair-msg", root).textContent = jobMsg(cur) || "…";
      const left = Math.max(0, PAIR_SECONDS - Math.round((Date.now() - t0) / 1000));
      $(".pair-count", root).textContent = `${left} s`;
      if (["done", "cancelled", "error"].includes(cur.state)) return finish(cur);
      await sleep(800);
      try { cur = await api(`jobs/${start.id}`); } catch { /* transient */ }
    }
  };

  $('[data-act="cancel"]', root).onclick = async () => {
    $(".pair-msg", root).textContent = tr("common.stopping");
    try { if (jobId) await api(`jobs/${jobId}/cancel`, { method: "POST" }); } catch (e) { toast(e.message, "error"); }
  };
  $('[data-act="retry"]', root).onclick = () => show("pick");
  $('[data-act="finish"]', root).onclick = () => onFinish?.(result);

  form.onsubmit = async (e) => {
    e.preventDefault();
    const address = form.address.value.trim();
    store.set("jura.pairAddress", address);
    try {
      const j = await api("pair", { method: "POST", body: { address, pin: form.pin.value.trim(), confirm: true } });
      jobId = j.id;
      follow(j);
    } catch (err) { toast(err.message, "error"); }
  };

  if (job) { jobId = job.id; follow(job); }
  else if (autostart) form.requestSubmit();
  else setTimeout(() => form.address.focus(), 50);

  return {
    stop() {
      if (polling && jobId) api(`jobs/${jobId}/cancel`, { method: "POST" }).catch(() => {});
      polling = false;
    },
    get waiting() { return polling; },
  };
}

// ---------------------------------------------------------------------------
// setup wizard (first run without a paired machine, or from Settings)
// ---------------------------------------------------------------------------
// "Skip" hides the wizard until the panel is opened again on this device.
const SETUP_SKIP = "jura.setupSkipped";
const setupSkipped = () => { try { return sessionStorage.getItem(SETUP_SKIP) === "1"; } catch { return false; } };
const skipSetup = () => { try { sessionStorage.setItem(SETUP_SKIP, "1"); } catch { /* private mode */ } };

// Simulation only for now: the server offers the wizard (meta.setup_wizard) only in the
// simulator or with --simulate-setup, and each device switches it on in Settings.
const SETUP_ON = "jura.setupWizard";
const wizardOn = () => Boolean(S.meta?.setup_wizard) && store.get(SETUP_ON, false) === true;

/** Simulator only: switch the whole panel between "paired" and "unpaired" to test both states. */
function simPanel() {
  if (!S.meta.sim_toggle) return "";
  const on = Boolean(S.meta.paired);
  return `<article class="panel pair-cta sim-cta"><span class="care-ico" aria-hidden="true">${icon("machine")}</span>
    <div class="grow"><h3>${esc(tr("sim.title"))} ${expBadge()}</h3><p class="muted small">${esc(tr("sim.text"))}</p></div>
    <button type="button" class="toggle${on ? " on" : ""}" role="switch" aria-checked="${on}" data-act="sim-toggle">${esc(tr(on ? "sim.on" : "sim.off"))}</button></article>`;
}

function bindSim(root) {
  const b = $('[data-act="sim-toggle"]', root);
  if (!b) return;
  b.onclick = async () => {
    b.disabled = true;
    try {
      const res = await api("simulator/paired", { method: "POST", body: { paired: !S.meta.paired } });
      S.info = null;
      await reloadMeta();
      toast(tr(res.paired ? "sim.toast_on" : "sim.toast_off"), "info");
      await pollGateway();
      render();
    } catch (e) { toast(e.message, "error"); b.disabled = false; }
  };
}

function setupPanel() {
  if (!S.meta.setup_wizard) return "";
  const on = wizardOn();
  return `<article class="panel pair-cta setup-cta"><div class="pair-icon" aria-hidden="true">${icon("compass")}</div>
    <div class="grow"><h3>${esc(tr("setup.title"))} ${expBadge()}</h3><p class="muted small">${esc(tr("setup.cta_text"))}</p></div>
    <div class="row wrap setup-cta-acts">
      <button type="button" class="toggle${on ? " on" : ""}" role="switch" aria-checked="${on}" data-act="setup-toggle">${esc(tr(on ? "setup.toggle_on" : "setup.toggle_off"))}</button>
      ${on ? `<button class="btn ghost" data-act="setup-open">${icon("compass")}${esc(tr("setup.open"))}</button>` : ""}
    </div></article>`;
}

/**
 * Step by step: language, which machine, pairing on the network, first profile.
 * The machine must already be on WiFi; for a new one the wizard sends the user to
 * J.O.E. first (WiFi data over Bluetooth comes later, once the protocol is known).
 */
function openSetupWizard({ auto = false } = {}) {
  if (!wizardOn()) return;
  const sim = S.meta.mode === "simulator";
  const STAGES = ["welcome", "machine", "connect", "profile", "done"];
  const STAGE_OF = { bluetooth: "machine", wifi: "machine", joining: "machine", joe: "machine" };
  let step = auto ? "welcome" : "machine";
  let path = "wifi"; // "wifi": already on the network · "new": not yet
  let flow = null;
  const trail = [];
  let gen = 0; // bumps on every step change, so async work of a step that was left stops
  let bt = null; // last /api/setup/status
  let devices = null; // last Bluetooth scan
  let device = null; // picked device (simulated module only)
  let ssid = null; // network name typed so far; the password is never kept
  let provJob = null; // running WiFi provisioning job
  let pairAt = null; // the machine's address once provisioning found it
  const stopProv = () => {
    if (provJob) api(`jobs/${provJob.id}/cancel`, { method: "POST" }).catch(() => {});
    provJob = null;
  };
  const m = modal(`<div class="setup"><ol class="setup-steps" aria-hidden="true"></ol><p class="setup-stage" aria-hidden="true"></p><div class="setup-body"></div></div>`, {
    wide: false,
    onClose: () => {
      flow?.stop();
      stopProv();
      gen++;
      // Closing an unfinished first-run wizard counts as "Skip".
      if (auto && !S.meta.paired) skipSetup();
    },
  });
  m.classList.add("setup-wrap");
  const body = $(".setup-body", m);

  const go = (next, { back = false } = {}) => {
    flow?.stop();
    flow = null;
    if (step === "joining") stopProv();
    gen++;
    if (!back) trail.push(step);
    step = next;
    draw();
  };
  const goBack = () => { if (trail.length) go(trail.pop(), { back: true }); };

  const nav = ({ back = true, skip = false, next = null, nextLabel = tr("setup.next") } = {}) => `<div class="row setup-nav">
      ${back && trail.length ? `${backBtn()}` : ""}
      ${skip ? `<button type="button" class="btn ghost" data-act="skip">${esc(tr("setup.skip"))}</button>` : ""}
      <span class="grow"></span>
      ${next ? `<button type="button" class="btn primary" data-act="next"><span>${esc(nextLabel)}</span>${icon("arrow")}</button>` : ""}
    </div>`;

  const bindNav = (onNext) => {
    $('[data-act="back"]', body)?.addEventListener("click", goBack);
    $('[data-act="skip"]', body)?.addEventListener("click", () => { skipSetup(); m.close(); });
    if (onNext) $('[data-act="next"]', body)?.addEventListener("click", onNext);
  };

  const drawStages = () => {
    const at = STAGES.indexOf(STAGE_OF[step] ?? step);
    const shown = auto ? STAGES : STAGES.slice(1);
    $(".setup-steps", m).innerHTML = shown.map((k) => {
      const i = STAGES.indexOf(k);
      return `<li class="${i < at ? "past" : i === at ? "now" : ""}"><span>${esc(tr(`setup.stage.${k}`))}</span></li>`;
    }).join("");
    // Phones show only the bar and this caption: five labels do not fit.
    $(".setup-stage", m).textContent = tr("setup.stage_of", { n: shown.indexOf(STAGES[at]) + 1, total: shown.length, name: tr(`setup.stage.${STAGES[at]}`) });
  };

  const steps = {
    welcome() {
      const cur = getLang();
      body.innerHTML = `<div class="setup-hero" aria-hidden="true">${icon("cup")}</div>
        <h2>${esc(tr("setup.welcome_title"))}</h2>
        <p class="muted">${esc(tr("setup.welcome_text"))}</p>
        <div class="setup-lang"><span class="muted small">${icon("globe")} ${esc(tr("settings.lang_title"))}</span>
          <div class="seg" role="group" aria-label="${esc(tr("settings.lang_title"))}">${Object.entries(LOCALES)
            .map(([k, l]) => `<button type="button" lang="${k}" data-lang="${k}" class="${k === cur ? "on" : ""}" aria-pressed="${k === cur}">${esc(l.name)}</button>`).join("")}</div></div>
        ${nav({ skip: true, next: true, nextLabel: tr("setup.start") })}`;
      // A new language redraws the panel behind and this step, without closing the wizard.
      $$("[data-lang]", body).forEach((b) => (b.onclick = () => { setLang(b.dataset.lang); applyLang(); draw(); }));
      bindNav(() => go("machine"));
    },
    machine() {
      const opt = (k, icon) => `<label class="setup-choice${path === k ? " on" : ""}"><input type="radio" name="path" value="${k}" ${path === k ? "checked" : ""}>
          <span class="ico" aria-hidden="true">${icon}</span><span class="grow"><strong>${esc(tr(`setup.path_${k}`))}</strong>
          <span class="muted small">${esc(tr(`setup.path_${k}_text`))}</span></span></label>`;
      body.innerHTML = `<h2>${esc(tr("setup.machine_title"))}</h2>
        <p class="muted">${esc(tr("setup.machine_text"))}</p>
        ${sim ? `<div class="warn-box"><strong>${esc(tr("setup.sim_title"))}</strong><p>${esc(tr("setup.sim_note"))}</p></div>`
          : S.meta.paired ? `<div class="danger-box"><strong>${esc(tr("common.attention"))}</strong><p>${esc(tr("pair.replace_warning", { label: S.meta.label }))}</p></div>` : ""}
        <div class="setup-choices" role="radiogroup">${opt("wifi", icon("wifi"))}${opt("new", icon("box"))}</div>
        ${nav({ skip: auto, next: true })}`;
      $$('input[name="path"]', body).forEach((r) => (r.onchange = () => {
        path = r.value;
        $$(".setup-choice", body).forEach((c) => c.classList.toggle("on", $("input", c).checked));
      }));
      bindNav(() => go(path === "new" ? "bluetooth" : "connect"));
    },
    bluetooth() {
      const my = gen;
      const live = () => my === gen;
      let scanning = false;
      body.innerHTML = `<div class="setup-hero" aria-hidden="true">${icon("wifi")}</div>
        <h2>${esc(tr("setup.bt_title"))}</h2>
        <p class="muted setup-bt-text"></p>
        <div class="setup-bt" aria-live="polite"></div>
        <div class="setup-scan"></div>
        ${nav({ next: true })}`;
      const next = $('[data-act="next"]', body);
      const canSend = () => Boolean(bt?.can_provision && bt?.bluetooth?.available);
      bindNav(() => go(canSend() ? "wifi" : "joe"));

      const signal = (rssi) => {
        const n = rssi >= -60 ? 4 : rssi >= -70 ? 3 : rssi >= -80 ? 2 : 1;
        return `${"▂▄▆█".slice(0, n)} ${rssi} dBm`;
      };
      const item = (d) => {
        const inner = `<span class="pair-icon" aria-hidden="true">${icon(d.likely ? "machine" : "wifi")}</span><span class="grow"><strong>${esc(d.name || tr("setup.bt_unnamed"))}</strong>
          <span class="muted small">${esc(d.likely ? tr("setup.bt_likely") : d.id)}${d.rssi != null ? ` · <span class="sig">${esc(signal(d.rssi))}</span>` : ""}</span></span>`;
        // Only a module the panel can talk to is something to pick; otherwise the list is information.
        return bt.can_provision
          ? `<button type="button" class="machine-pick${d.id === device ? " on" : ""}" data-dev="${esc(d.id)}" aria-pressed="${d.id === device}">${inner}</button>`
          : `<div class="machine-pick static">${inner}</div>`;
      };

      const paint = () => {
        if (!live()) return;
        const b = bt?.bluetooth;
        $(".setup-bt-text", body).textContent = tr("setup.bt_text", { host: bt?.host || "…" });
        let html;
        if (!bt || bt.state === "checking") {
          html = `<div class="setup-status"><span class="setup-spin" aria-hidden="true"></span>${esc(tr("setup.bt_checking"))}</div>`;
        } else if (b?.available) {
          html = `<div class="setup-status ok">${icon("check")}${esc(tr("setup.bt_ok"))}${bt.transport === "simulated" ? ` <span class="badge exp">${esc(tr("setup.sim_badge"))}</span>` : ""}</div>`;
        } else {
          const kind = b?.kind || "error";
          const hint = trOpt(`setup.hint.${kind}.${bt.os}`) ?? trOpt(`setup.hint.${kind}`) ?? tr("setup.hint.error");
          html = `<div class="setup-status bad"><strong>${icon("warn")} ${esc(trServer(`ble_${kind}`, { detail: b?.detail || "" }, b?.detail || kind))}</strong>
            <p>${esc(hint)}</p>${b?.detail && kind !== "missing" && kind !== "error" ? `<p class="muted small setup-detail">${esc(b.detail)}</p>` : ""}
            <button type="button" class="btn ghost" data-act="recheck">${icon("refresh")}${esc(tr("setup.bt_recheck"))}</button></div>`;
        }
        $(".setup-bt", body).innerHTML = html;

        let scan = "";
        if (bt?.state !== "checking" && b?.available) {
          scan = `<p class="muted small setup-mode-hint">${esc(tr("setup.bt_mode_hint"))}</p>
            <div class="row pair-scan"><button type="button" class="btn ${devices ? "ghost" : "primary"}" data-act="scan" ${scanning ? "disabled" : ""}>${icon("search")}${esc(tr(scanning ? "setup.bt_scanning" : devices ? "setup.bt_rescan" : "setup.bt_scan"))}</button></div>`;
          if (devices && !scanning) {
            const likely = devices.filter((d) => d.likely);
            const rest = devices.filter((d) => !d.likely);
            scan += devices.length
              ? `${likely.length ? `<div class="machine-list">${likely.map(item).join("")}</div>` : `<p class="muted small">${esc(tr("setup.bt_no_likely"))}</p>`}
                 ${rest.length ? `<details class="setup-others"${likely.length ? "" : " open"}><summary>${esc(tr("setup.bt_others", { n: rest.length }))}</summary><div class="machine-list">${rest.map(item).join("")}</div></details>` : ""}
                 <p class="muted small">${esc(tr(bt.can_provision ? "setup.bt_pick" : "setup.bt_guess_note"))}</p>`
              : `<p class="muted">${esc(tr("setup.bt_none"))}</p>`;
          }
        }
        $(".setup-scan", body).innerHTML = scan;
        if (next) {
          next.innerHTML = `<span>${esc(tr(canSend() ? "setup.next" : "setup.bt_to_joe"))}</span>${icon("arrow")}`;
          next.disabled = canSend() && !devices?.some((d) => d.id === device);
        }
        $('[data-act="recheck"]', body)?.addEventListener("click", async () => {
          try { bt = await api("setup/check", { method: "POST" }); } catch (e) { return toast(e.message, "error"); }
          poll();
        });
        $('[data-act="scan"]', body)?.addEventListener("click", async () => {
          scanning = true;
          paint();
          try {
            devices = (await api("setup/scan", { method: "POST" })).devices;
            if (!devices.some((d) => d.id === device)) device = devices.find((d) => d.likely)?.id ?? null;
            if (!bt.can_provision) device = null;
          } catch (e) {
            toast(e.message, "error");
            try { bt = await api("setup/status"); } catch { /* keep the old one */ }
          } finally {
            scanning = false;
            paint();
          }
        });
        $$("[data-dev]", body).forEach((el) => (el.onclick = () => { device = el.dataset.dev; paint(); }));
      };

      const poll = async () => {
        for (let i = 0; i < 40 && live(); i++) {
          try { bt = await api("setup/status"); } catch (e) { toast(e.message, "error"); return; }
          paint();
          if (bt.state !== "checking") return;
          await sleep(1000);
        }
      };
      paint();
      poll();
    },
    wifi() {
      const w = bt?.wifi;
      const dev = devices?.find((d) => d.id === device);
      const fromHint = ssid == null && Boolean(w?.ssid);
      body.innerHTML = `<div class="setup-hero" aria-hidden="true">${icon("wifi")}</div>
        <h2>${esc(tr("setup.wifi_title"))}</h2>
        <p class="muted">${esc(tr("setup.wifi_text", { name: dev?.name || device || "" }))}</p>
        <form class="setup-wifi" autocomplete="off">
          <label class="field"><span>${esc(tr("setup.wifi_ssid"))}</span><input name="ssid" required maxlength="32" spellcheck="false" autocapitalize="off" placeholder="${esc(tr("setup.wifi_ssid_ph"))}" value="${esc(ssid ?? w?.ssid ?? "")}"></label>
          ${fromHint ? `<p class="muted small setup-note">${esc(tr("setup.wifi_hint_from"))}</p>` : ""}
          <label class="field"><span>${esc(tr("setup.wifi_password"))}</span>
            <span class="pw-row"><input name="password" type="password" maxlength="63" autocomplete="new-password" spellcheck="false" autocapitalize="off" placeholder="${esc(tr("setup.wifi_password_ph"))}">
            <button type="button" class="icon-btn" data-act="eye" aria-pressed="false" aria-label="${esc(tr("setup.wifi_show"))}">${icon("eye")}</button></span></label>
          ${w?.band === "5" ? `<div class="warn-box"><strong>${esc(tr("setup.wifi_5ghz_title"))}</strong><p>${esc(tr("setup.wifi_5ghz"))}</p></div>` : ""}
          <p class="muted small setup-note">${esc(tr("setup.wifi_rules"))}</p>
          <div class="danger-box"><strong>${esc(tr("common.attention"))}</strong><p>${esc(tr("setup.wifi_danger"))}</p></div>
          <p class="muted small setup-note setup-privacy">${icon("lock")}<span>${esc(tr("setup.wifi_privacy"))}</span></p>
          <label class="check"><input type="checkbox" name="ack"> <span>${esc(tr("setup.wifi_ack"))}</span></label>
          <div class="row setup-nav">
            ${backBtn()}
            <span class="grow"></span>
            <button type="submit" class="btn primary" disabled>${esc(tr("setup.wifi_send"))}</button></div>
        </form>`;
      bindNav();
      const form = $("form", body);
      const send = $('[type="submit"]', form);
      form.ack.onchange = () => (send.disabled = !form.ack.checked);
      form.ssid.oninput = () => (ssid = form.ssid.value);
      $('[data-act="eye"]', form).onclick = (e) => {
        const show = form.password.type === "password";
        form.password.type = show ? "text" : "password";
        e.currentTarget.setAttribute("aria-pressed", String(show));
        e.currentTarget.setAttribute("aria-label", tr(show ? "setup.wifi_hide" : "setup.wifi_show"));
      };
      form.onsubmit = async (e) => {
        e.preventDefault();
        ssid = form.ssid.value;
        send.disabled = true;
        try {
          provJob = await api("setup/provision", { method: "POST", body: { device, ssid, password: form.password.value, confirm: true } });
          form.password.value = "";
          go("joining");
        } catch (err) {
          toast(err.message, "error");
          send.disabled = !form.ack.checked;
        }
      };
      setTimeout(() => (form.ssid.value ? form.password : form.ssid).focus(), 50);
    },
    async joining() {
      const my = gen;
      const ORDER = ["sending", "joining", "discovering"];
      body.innerHTML = `<div class="pair-wait" aria-hidden="true"><span class="pair-pulse"></span><span class="pair-icon big join-icon">${icon("wifi")}</span></div>
        <h2 class="join-title">${esc(tr("setup.join_title"))}</h2>
        <ol class="setup-progress">${ORDER.map((k) => `<li data-k="${k}"><span class="dot" aria-hidden="true"></span>${esc(tr(`setup.join_step.${k}`))}</li>`).join("")}</ol>
        <p class="muted join-msg" aria-live="polite"></p>
        <div class="row center setup-nav join-acts"><button type="button" class="btn ghost" data-act="cancel">${esc(tr("common.cancel"))}</button></div>`;
      $('[data-act="cancel"]', body).onclick = async (e) => {
        e.currentTarget.disabled = true;
        $(".join-msg", body).textContent = tr("common.stopping");
        try { if (provJob) await api(`jobs/${provJob.id}/cancel`, { method: "POST" }); } catch (err) { toast(err.message, "error"); }
      };
      let cur = provJob;
      while (my === gen && cur) {
        const at = Math.max(0, ORDER.indexOf(cur.frames?.at(-1)?.step ?? "sending"));
        const ended = !["queued", "running"].includes(cur.state);
        $$(".setup-progress li", body).forEach((li, i) => {
          li.className = cur.state === "done" || i < at ? "past" : i === at ? (ended ? "bad" : "now") : "";
        });
        $(".join-msg", body).textContent = jobMsg(cur);
        if (cur.state === "done") {
          provJob = null;
          pairAt = cur.params?.address || null;
          await sleep(800);
          if (my !== gen) return;
          go("connect");
          // Back from pairing returns to the WiFi form, not to this finished step.
          trail.splice(trail.lastIndexOf("joining"), 1);
          return;
        }
        if (ended) {
          provJob = null;
          $(".pair-wait", body).classList.add("ended");
          $(".join-icon", body).innerHTML = icon(cur.state === "cancelled" ? "stop" : "warn");
          $(".join-title", body).textContent = tr(cur.state === "cancelled" ? "setup.join_cancelled" : "setup.join_fail_title");
          $(".join-acts", body).innerHTML = `<button type="button" class="btn ghost" data-act="back">${icon("back")}${esc(tr("setup.join_back_wifi"))}</button>
            <button type="button" class="btn ghost" data-act="joe">${esc(tr("setup.bt_to_joe"))}</button>`;
          bindNav();
          $('[data-act="joe"]', body).onclick = () => go("joe");
          return;
        }
        await sleep(700);
        try { cur = await api(`jobs/${cur.id}`); } catch { /* transient */ }
      }
    },
    joe() {
      body.innerHTML = `<div class="setup-hero" aria-hidden="true">${icon("phone")}</div>
        <h2>${esc(tr("setup.joe_title"))}</h2>
        <p class="muted">${esc(tr("setup.joe_text"))}</p>
        <ol class="setup-list">${["joe_1", "joe_2", "joe_3"].map((k) => `<li>${esc(tr(`setup.${k}`))}</li>`).join("")}</ol>
        <p class="muted small">${esc(tr("setup.joe_note"))}</p>
        ${nav({ next: true, nextLabel: tr("setup.joe_done") })}`;
      bindNav(() => go("connect"));
    },
    connect() {
      body.innerHTML = `<h2>${esc(tr("setup.connect_title"))}</h2><div class="setup-pair"></div>${nav()}`;
      bindNav();
      const backBtn = $('[data-act="back"]', body);
      const found = pairAt;
      pairAt = null;
      flow = mountPairing($(".setup-pair", body), {
        inWizard: true,
        address: found || "",
        autostart: Boolean(found),
        reason: tr("setup.connect_text"),
        // While the machine waits for OK there is no going back: Cancel first.
        onState: (s) => backBtn?.classList.toggle("hidden", s === "wait"),
        // Paired now: Back from the profile step skips the finished pairing.
        onFinish: () => { go("profile"); trail.splice(trail.lastIndexOf("connect"), 1); },
      });
    },
    profile() {
      const has = S.profiles.length > 0;
      if (has) {
        body.innerHTML = `<div class="setup-hero" aria-hidden="true">${icon("users")}</div>
          <h2>${esc(tr("setup.profile_title"))}</h2>
          <p class="muted">${esc(tr("setup.profiles_have", { n: S.profiles.length }))}</p>
          <div class="setup-avatars">${S.profiles.slice(0, 8).map((p) => `<span class="avatar" style="--c:${esc(p.color)}" title="${esc(p.name)}"><span>${esc(p.emoji)}</span></span>`).join("")}</div>
          ${nav({ next: true })}`;
        return bindNav(() => go("done"));
      }
      let emoji = EMOJIS[0];
      body.innerHTML = `<div class="setup-hero" aria-hidden="true">${icon("users")}</div>
        <h2>${esc(tr("setup.profile_title"))}</h2>
        <p class="muted">${esc(tr("setup.profile_text"))}</p>
        <form class="setup-profile" autocomplete="off">
          <label class="field"><span>${esc(tr("profile.name"))}</span><input name="name" required maxlength="32" placeholder="${esc(tr("profile.name_ph"))}"></label>
          <div class="emoji-grid">${EMOJIS.slice(0, 9).map((e) => `<button type="button" data-e="${e}" class="${e === emoji ? "on" : ""}">${e}</button>`).join("")}</div>
          <div class="row setup-nav">
            ${trail.length ? `${backBtn()}` : ""}
            <button type="button" class="btn ghost" data-act="later">${esc(tr("setup.profile_later"))}</button>
            <span class="grow"></span>
            <button type="submit" class="btn primary"><span>${esc(tr("profile.create"))}</span>${icon("arrow")}</button></div>
        </form>`;
      bindNav();
      const form = $("form", body);
      $$("[data-e]", body).forEach((b) => (b.onclick = () => {
        emoji = b.dataset.e;
        $$("[data-e]", body).forEach((x) => x.classList.toggle("on", x === b));
      }));
      $('[data-act="later"]', body).onclick = () => go("done");
      form.onsubmit = async (e) => {
        e.preventDefault();
        try {
          const p = await api("profiles", { method: "POST", body: { name: form.name.value, emoji, color: COLORS[0] } });
          await loadProfiles();
          selectProfile(p.id);
          render();
          go("done");
        } catch (err) { toast(err.message, "error"); }
      };
      setTimeout(() => form.name.focus(), 50);
    },
    done() {
      body.innerHTML = `<div class="setup-hero ok" aria-hidden="true">${icon("check")}</div>
        <h2>${esc(tr("setup.done_title"))}</h2>
        <p class="muted">${esc(tr(sim ? "setup.done_sim" : S.meta.paired ? "setup.done_text" : "setup.done_unpaired"))}</p>
        <div class="row center"><button type="button" class="btn primary" data-act="finish">${icon("cup")}${esc(tr("setup.done_cta"))}</button></div>`;
      $('[data-act="finish"]', body).onclick = () => { m.close(); location.hash = "#/profile"; render(); };
    },
  };

  function draw() {
    drawStages();
    steps[step]();
    body.scrollTop = 0;
    $(".modal", m).scrollTop = 0;
  }
  draw();
  return m;
}

// ---------------------------------------------------------------------------
// profile dialogs
// ---------------------------------------------------------------------------
const EMOJIS = ["☕", "🦊", "🐻", "🐼", "🦉", "🐱", "🐶", "🚀", "🌿", "🔥", "🎧", "🍩", "🕷️", "👱‍♂️", "👱‍♀️", "🦇", "🐩", "🦄"];
const COLORS = ["#ff8a5b", "#c084fc", "#38bdf8", "#34d399", "#fbbf24", "#f472b6", "#a3e635"];

function openProfileDialog(existing = null) {
  let emoji = existing?.emoji ?? EMOJIS[0];
  let color = existing?.color ?? COLORS[S.profiles.length % COLORS.length];
  const m = modal(`<form class="profile-form" autocomplete="off">
    <h2>${esc(tr(existing ? "profile.edit" : "profile.new"))}</h2>
    <div class="avatar big" style="--c:${color}"><span>${emoji}</span></div>
    <label class="field"><span>${esc(tr("profile.name"))}</span><input name="name" required maxlength="32" placeholder="${esc(tr("profile.name_ph"))}"></label>
    <div class="param-head"><span>${esc(tr("profile.avatar"))}</span></div>
    <div class="emoji-grid">${EMOJIS.map((e) => `<button type="button" data-e="${e}" class="${e === emoji ? "on" : ""}">${e}</button>`).join("")}</div>
    <div class="param-head"><span>${esc(tr("profile.color"))}</span></div>
    <div class="color-grid">${COLORS.map((c) => `<button type="button" data-c="${c}" style="--c:${c}" class="${c === color ? "on" : ""}"></button>`).join("")}</div>
    <div class="row end">${existing ? `<button type="button" class="btn danger ghost" data-act="del">${esc(tr("profile.delete"))}</button>` : ""}
      <button class="btn primary" type="submit">${esc(tr(existing ? "common.save" : "profile.create"))}</button></div>
  </form>`);
  const form = $("form", m);
  form.name.value = existing?.name ?? "";
  setTimeout(() => form.name.focus(), 50);
  const av = $(".avatar", m);
  $$("[data-e]", m).forEach((b) => (b.onclick = () => {
    emoji = b.dataset.e; $("span", av).textContent = emoji;
    $$("[data-e]", m).forEach((x) => x.classList.toggle("on", x === b));
  }));
  $$("[data-c]", m).forEach((b) => (b.onclick = () => {
    color = b.dataset.c; av.style.setProperty("--c", color);
    $$("[data-c]", m).forEach((x) => x.classList.toggle("on", x === b));
  }));
  $('[data-act="del"]', m)?.addEventListener("click", () => actionSheet({
    title: tr("profile.delete_confirm", { name: existing.name }),
    sub: esc(tr("undo.hint")),
    items: [{
      icon: icon("trash"), label: tr("undo.delete_profile"), danger: true,
      run: async () => {
        try {
          const res = await api(`profiles/${existing.id}`, { method: "DELETE" });
          const wasCurrent = S.profileId === existing.id;
          if (wasCurrent) selectProfile(null);
          m.close(); await loadProfiles(); render();
          undoToast(tr("undo.profile_deleted", { name: existing.name }), async () => {
            await api("profiles/restore", { method: "POST", body: { profile: res.removed, index: res.index } });
            if (wasCurrent) selectProfile(res.removed.id);
          });
        } catch (e) { toast(e.message, "error"); }
      },
    }],
  }));
  form.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const body = { name: form.name.value, emoji, color };
      const p = existing
        ? await api(`profiles/${existing.id}`, { method: "PUT", body })
        : await api("profiles", { method: "POST", body });
      m.close();
      await loadProfiles();
      selectProfile(p.id);
      render();
    } catch (err) { toast(err.message, "error"); }
  };
}

function selectProfile(id) {
  S.profileId = id;
  store.set("jura.profile", id);
  renderProfileSwitch();
}

// ---------------------------------------------------------------------------
// views
// ---------------------------------------------------------------------------
const VIEWS = {
  profile: { icon: icon("cup"), render: viewProfile },
  menu: { icon: icon("menu"), render: viewMenu },
  machine: { icon: icon("machine"), render: viewMachine },
  stats: { icon: icon("stats"), render: viewStats },
  care: { icon: icon("care"), render: viewCare },
  settings: { icon: icon("settings"), render: viewSettings },
  advanced: { icon: icon("advanced"), render: viewAdvanced },
};
// Titles follow the panel language, so they are read at render time.
Object.entries(VIEWS).forEach(([k, v]) => Object.defineProperty(v, "title", { get: () => tr(`view.${k}`) }));
// Phones and tablets: these sit in the bottom bar, the rest behind "Więcej".
// "menu" has no tab of its own: it is the second half of the Moje kawy | Menu switch (see kawySwitch).
const TABS = ["profile", "machine", "stats"];
const MORE = ["care", "settings", "advanced"];

const coffees = (n) => tr("count.coffees", { n });

/** Moje kawy | Menu ekspresu: shown on phones and tablets, where the bottom bar has one tab for both. */
const kawySwitch = (active) => `<div class="kawy-switch" role="group" aria-label="${esc(tr("view.profile"))} / ${esc(tr("menu.title"))}">
  <a href="#/profile"${active === "profile" ? ' class="on" aria-current="page"' : ""}>${esc(tr("view.profile"))}</a>
  <a href="#/menu"${active === "menu" ? ' class="on" aria-current="page"' : ""}>${esc(tr("menu.title"))}</a></div>`;

const brewDrink = (p, d) =>
  brew({ product: d.product, params: d.params, preselections: d.preselections, title: d.title, profile_id: p.id, drink_id: d.id });

const drinkPayload = (d, title = d.title) => ({
  title, note: d.note || "", product: d.product, params: d.params, preselections: d.preselections,
});

function viewProfile(el) {
  if (!S.profiles.length || !profile()) {
    el.innerHTML = `${kawySwitch("profile")}<section class="hero">
        <div class="hero-text"><h1>${esc(tr("home.who"))}</h1>
        <p class="muted wide-only">${esc(tr("home.intro"))}</p>
        <p class="muted narrow-only">${esc(tr("home.pick"))}</p></div>
        <div class="hero-art">${drinkSVG("latte_macchiato", S.products.latte_macchiato)}</div>
      </section>
      <div class="profile-grid">
        ${S.profiles.map((p) => `<button class="profile-card" data-id="${p.id}" style="--c:${esc(p.color)}">
            <div class="avatar"><span>${esc(p.emoji)}</span></div><strong>${esc(p.name)}</strong>
            <span class="muted small wide-only">${esc(coffees(p.drinks.length))} · ${esc(tr("count.brews", { n: p.brews ?? 0 }))}</span>
            <span class="muted small narrow-only">${esc(coffees(p.drinks.length))}</span></button>`).join("")}
        <button class="profile-card add" data-act="new"><div class="avatar"><span>${icon("plus")}</span></div><strong>${esc(tr("profile.new"))}</strong></button>
      </div>`;
    $$(".profile-card[data-id]", el).forEach((b) => (b.onclick = () => { selectProfile(b.dataset.id); render(); }));
    $('[data-act="new"]', el).onclick = () => openProfileDialog();
    return;
  }
  const p = profile();
  const last = p.drinks.filter((d) => d.last_brewed).sort((a, b) => b.last_brewed - a.last_brewed)[0];
  const usual = usualDrink(p);
  const quick = usual ? usual.drink : last;
  el.innerHTML = `<div class="timer-slot"></div><div class="meter-slot"></div>${kawySwitch("profile")}<section class="profile-head" style="--c:${esc(p.color)}">
      <div class="avatar big"><span>${esc(p.emoji)}</span></div>
      <div class="ph-text"><h1>${esc(tr("profile.hello", { name: p.name }))}</h1>
      <p class="muted">${esc(p.drinks.length ? tr("profile.summary", { coffees: coffees(p.drinks.length), n: p.brews ?? 0 }) : tr("profile.empty"))}</p></div>
      <div class="row end ph-actions">
        <button class="btn ghost" data-act="edit" aria-label="${esc(tr("profile.edit"))}">${icon("edit")}<span> ${esc(tr("profile.edit_btn"))}</span></button>
        <button class="btn ghost" data-act="switch" aria-label="${esc(tr("profile.switch_aria"))}">${icon("users")}<span> ${esc(tr("profile.switch_btn"))}</span></button>
        <button class="btn primary ph-add" data-act="add">${icon("plus")}${esc(tr("editor.new_title"))}</button>
      </div>
    </section>
    ${quick ? `<div class="again${usual ? " usual" : ""}">
      <div class="again-art">${drinkSVG(quick.product, S.products[quick.product], quick.params, { preselections: quick.preselections, animate: false })}</div>
      <p><span class="muted small">${esc(usual ? tr("profile.usual", { n: usual.n }) : tr("profile.last", { when: whenLabel(last.last_brewed) }))}</span><strong>${esc(quick.title)}</strong></p>
      <button class="btn primary" data-act="again">${icon("cup")}${esc(usual ? tr("drink.brew") : tr("profile.again"))}</button></div>` : ""}
    <div class="drink-grid">
      ${p.drinks.map((d, i) => `<article class="drink-card" style="--i:${i}" data-id="${d.id}">
          <div class="drink-art">${drinkSVG(d.product, S.products[d.product], d.params, { preselections: d.preselections })}</div>
          <div class="drink-info">
            <span class="kicker">${esc(drinkLabel(d.product))}${d.brews ? `<span class="count"> · ${d.brews}×</span>` : ""}</span>
            <h3>${esc(d.title)}</h3>
            ${d.note ? `<p class="muted small note">${esc(d.note)}</p>` : ""}
            <div class="chips wide-only">${paramSummary(d.product, d.params, d.preselections)}</div>
            <p class="drink-sum narrow-only">${esc(paramShort(d.product, d.params))}</p>
            <div class="drink-actions">
              <button class="btn primary brew-btn" data-act="brew">${icon("cup")}${esc(tr("drink.brew"))}</button>
              <button class="icon-btn order-btn" data-act="order" aria-label="${esc(tr("order.add_aria", { title: d.title }))}" title="${esc(tr("order.add"))}">${icon("receipt")}</button>
              <button class="icon-btn" data-act="more" aria-label="${esc(tr("drink.more_aria", { title: d.title }))}" title="${esc(tr("drink.more"))}">${icon("more")}</button>
            </div>
          </div></article>`).join("")}
      <button class="drink-card add" data-act="add"><span class="plus">${icon("plus")}</span><strong>${esc(tr("profile.add_card"))}</strong><span class="muted small wide-only">${esc(tr("profile.add_card_sub"))}</span></button>
    </div>`;
  $$('[data-act="add"]', el).forEach((b) => (b.onclick = () => openEditor()));
  $('.profile-head [data-act="edit"]', el).onclick = () => openProfileDialog(p);
  $('[data-act="switch"]', el).onclick = () => { selectProfile(null); render(); };
  $('[data-act="again"]', el)?.addEventListener("click", () => brewDrink(p, quick));
  $$(".drink-card[data-id]", el).forEach((card) => {
    const d = p.drinks.find((x) => x.id === card.dataset.id);
    $('[data-act="brew"]', card).onclick = () => brewDrink(p, d);
    $('[data-act="order"]', card).onclick = () => addToOrder(orderFromDrink(p, d));
    $('[data-act="more"]', card).onclick = () => drinkMenu(p, d);
  });
  enableDrinkDrag(el, p);
  renderSchedules();
  renderMeterChips();
  loadMeters().then(renderMeterChips);
}

// ---------------------------------------------------------------------------
// coffees for later: the panel server keeps the plan and brews at that moment
// ---------------------------------------------------------------------------
const MIN_AHEAD_MIN = 1;
const MAX_AHEAD_DAYS = 30;
const pad2 = (n) => String(n).padStart(2, "0");
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const isoDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const isoTime = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

/** "dziś 7:00", "jutro 7:00", else "pt 12 gru, 07:00" in the panel language. */
function planWhen(ts) {
  const d = new Date(ts * 1000);
  const tag = LOCALES[getLang()].tag;
  const time = d.toLocaleTimeString(tag, { hour: "2-digit", minute: "2-digit" });
  const days = Math.round((dayStart(d) - dayStart(new Date())) / 86400000);
  if (days === 0) return tr("sched.today", { time });
  if (days === 1) return tr("sched.tomorrow", { time });
  return d.toLocaleString(tag, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** "za 45 min", "za 3 h 10 min", "za 4 dni". */
function untilLabel(seconds) {
  const min = Math.max(0, Math.round(seconds / 60));
  if (min < 60) return tr("sched.in_min", { m: min });
  if (min < 48 * 60) return tr("sched.in_h", { h: Math.floor(min / 60), m: min % 60 });
  return tr("sched.in_days", { n: Math.round(min / 1440) });
}

/** Planned coffees on Moje kawy, for every device (the server keeps them), each with "cancel". */
function renderSchedules() {
  const slot = $(".timer-slot");
  if (!slot) return;
  slot.innerHTML = S.schedules.map((plan) => `<div class="timer-banner" role="status">
      <span class="timer-ico" aria-hidden="true">${icon("clock")}</span>
      <div class="grow"><strong>${esc(tr("sched.banner", { title: plan.title, when: planWhen(plan.at) }))}</strong>
        <span class="muted small">${plan.profile_name ? `${esc(plan.profile_name)} · ` : ""}${esc(tr("sched.keep_on"))}</span></div>
      <button type="button" class="icon-btn" data-plan="${esc(plan.id)}" aria-label="${esc(tr("sched.cancel_aria", { title: plan.title }))}">${icon("x")}</button>
    </div>`).join("");
  $$("[data-plan]", slot).forEach((b) => (b.onclick = () => {
    const plan = S.schedules.find((x) => x.id === b.dataset.plan);
    if (!plan) return;
    actionSheet({
      title: tr("sched.cancel_title", { title: plan.title }),
      sub: esc(planWhen(plan.at)),
      items: [{
        icon: icon("x"), label: tr("sched.cancel"), danger: true,
        run: async () => {
          try {
            await api(`schedule/${plan.id}`, { method: "DELETE" });
            toast(tr("sched.cancelled", { title: plan.title }), "ok");
          } catch (e) { toast(e.message, "error"); }
          S.schedules = S.schedules.filter((x) => x.id !== plan.id);
          renderSchedules();
        },
      }],
    });
  }));
}

function openSchedule(p, d) {
  if (!S.meta.paired) return openPairDialog({ reason: tr("brew.pair_first") });
  // Default: one hour from now, rounded up to 5 minutes.
  const first = new Date(Math.ceil((Date.now() + 3600000) / 300000) * 300000);
  const today = new Date();
  const last = new Date(today.getTime() + MAX_AHEAD_DAYS * 86400000);
  const morning = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 7, 0);
  const presets = [
    [tr("sched.in_30"), () => new Date(Math.ceil((Date.now() + 1800000) / 60000) * 60000)],
    [tr("sched.in_60"), () => new Date(Math.ceil((Date.now() + 3600000) / 60000) * 60000)],
    [tr("sched.tomorrow_7"), () => morning],
  ];
  const m = modal(`<form class="schedule">
      <h2>${esc(tr("sched.title", { title: d.title }))}</h2>
      <p class="muted">${esc(tr("sched.text"))}</p>
      <div class="schedule-when">
        <label class="field"><span>${esc(tr("sched.date"))}</span><input type="date" name="date" required value="${isoDate(first)}" min="${isoDate(today)}" max="${isoDate(last)}"></label>
        <label class="field"><span>${esc(tr("sched.time"))}</span><input type="time" name="time" required value="${isoTime(first)}"></label>
      </div>
      <p class="muted small schedule-hint" aria-live="polite"></p>
      <div class="row schedule-presets">${presets.map(([l], i) => `<button type="button" class="btn ghost" data-preset="${i}">${esc(l)}</button>`).join("")}</div>
      <div class="warn-box">${icon("warn")}<p>${esc(tr("sched.warn"))}</p></div>
      <label class="check"><input type="checkbox" name="ack"> <span>${esc(tr("common.ack"))}</span></label>
      <div class="row end">
        <button type="button" class="btn ghost" data-act="no">${esc(tr("common.cancel"))}</button>
        <button class="btn primary" data-act="yes" disabled>${icon("clock")}${esc(tr("sched.cta"))}</button>
      </div></form>`, { sheet: PHONE_UI });
  const form = $("form", m);
  const yes = $('[data-act="yes"]', m);
  const hint = $(".schedule-hint", m);
  // "YYYY-MM-DDTHH:MM" without a zone is local time on the phone.
  const chosen = () => (form.date.value && form.time.value ? new Date(`${form.date.value}T${form.time.value}`) : null);
  const ahead = () => { const c = chosen(); return c ? (c.getTime() - Date.now()) / 1000 : NaN; };
  const valid = () => { const a = ahead(); return a >= MIN_AHEAD_MIN * 60 && a <= MAX_AHEAD_DAYS * 86400; };
  const update = () => {
    const ok = valid();
    hint.textContent = !chosen() ? "" : ok ? `${planWhen(chosen().getTime() / 1000)} · ${untilLabel(ahead())}` : tr("sched.window");
    hint.classList.toggle("bad", !!chosen() && !ok);
    yes.disabled = !form.ack.checked || !ok;
  };
  form.ack.onchange = update;
  form.date.oninput = update;
  form.time.oninput = update;
  update();
  $('[data-act="no"]', m).onclick = () => m.close();
  $$("[data-preset]", m).forEach((b) => (b.onclick = () => {
    const t = presets[b.dataset.preset][1]();
    form.date.value = isoDate(t);
    form.time.value = isoTime(t);
    update();
  }));
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!form.ack.checked || !valid()) return;
    yes.disabled = true;
    try {
      const plan = await api("schedule", {
        method: "POST",
        body: {
          product: d.product, params: d.params, preselections: d.preselections || [], title: d.title,
          profile_id: p.id, drink_id: d.id, at: Math.floor(chosen().getTime() / 1000), confirm: true,
        },
      });
      S.schedules = [...S.schedules, plan].sort((a, b) => a.at - b.at);
      m.close();
      renderSchedules();
      toast(tr("sched.done", { title: d.title, when: planWhen(plan.at) }), "ok");
    } catch (err) {
      update();
      toast(err.message, "error");
    }
  };
}

/** Edit, duplicate, copy, move, shortcut link and delete for one saved drink. */
function drinkMenu(p, d) {
  const idx = p.drinks.findIndex((x) => x.id === d.id);
  const others = S.profiles.filter((x) => x.id !== p.id);
  actionSheet({
    title: d.title,
    sub: esc(drinkLabel(d.product)),
    items: [
      { icon: icon("receipt"), label: tr("order.add"), run: () => addToOrder(orderFromDrink(p, d)) },
      { icon: icon("edit"), label: tr("dm.edit"), run: () => openEditor({ drink: d }) },
      { icon: icon("copy"), label: tr("dm.duplicate"), run: () => duplicateDrink(p, d) },
      others.length && { icon: icon("users"), label: tr("dm.copy_to"), run: () => copyDrinkTo(p, d, others) },
      idx > 0 && { icon: icon("up"), label: tr("dm.earlier"), run: () => moveDrink(p, idx, idx - 1) },
      idx < p.drinks.length - 1 && { icon: icon("down"), label: tr("dm.later"), run: () => moveDrink(p, idx, idx + 1) },
      { icon: icon("link"), label: tr("dm.shortcut"), run: () => openShortcut(p, d) },
      { icon: icon("clock"), label: tr("dm.schedule"), run: () => openSchedule(p, d) },
      { icon: icon("trash"), label: tr("dm.delete"), danger: true, run: () => deleteDrink(p, d) },
    ],
  });
}

async function duplicateDrink(p, d) {
  try {
    await api(`profiles/${p.id}/drinks`, { method: "POST", body: drinkPayload(d, tr("dm.copy_suffix", { title: d.title }).slice(0, 40)) });
    toast(tr("dm.duplicated", { title: d.title }), "ok");
    await loadProfiles(); render();
  } catch (e) { toast(e.message, "error"); }
}

function copyDrinkTo(p, d, others) {
  actionSheet({
    title: tr("dm.copy_title", { title: d.title }),
    items: others.map((o) => ({
      icon: esc(o.emoji),
      label: o.name,
      run: async () => {
        try {
          await api(`profiles/${o.id}/drinks`, { method: "POST", body: drinkPayload(d) });
          toast(tr("dm.copied", { name: o.name }), "ok");
          await loadProfiles(); render();
        } catch (e) { toast(e.message, "error"); }
      },
    })),
  });
}

async function saveOrder(p, ids) {
  try {
    await api(`profiles/${p.id}/order`, { method: "PUT", body: { ids } });
    await loadProfiles(); render();
  } catch (e) { toast(e.message, "error"); }
}

function moveDrink(p, from, to) {
  const ids = p.drinks.map((x) => x.id);
  ids.splice(to, 0, ids.splice(from, 1)[0]);
  saveOrder(p, ids);
}

/** Straight from the ⋯ menu's red item; the toast offers "Cofnij" for 6 s. */
async function deleteDrink(p, d) {
  try {
    const res = await api(`profiles/${p.id}/drinks/${d.id}`, { method: "DELETE" });
    await loadProfiles(); render();
    undoToast(tr("undo.drink_deleted", { title: d.title }), () =>
      api(`profiles/${p.id}/drinks/restore`, { method: "POST", body: { drink: res.removed, index: res.index } }));
  } catch (e) { toast(e.message, "error"); }
}

/** Drag a drink card onto another to reorder (mouse only; phones use the ⋯ menu). */
function enableDrinkDrag(el, p) {
  if (!matchMedia("(pointer: fine)").matches) return;
  let dragged = null;
  $$(".drink-card[data-id]", el).forEach((card) => {
    card.draggable = true;
    card.ondragstart = (e) => { dragged = card.dataset.id; card.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; };
    card.ondragend = () => { dragged = null; $$(".drag-over, .dragging", el).forEach((x) => x.classList.remove("drag-over", "dragging")); };
    card.ondragover = (e) => { if (dragged && dragged !== card.dataset.id) { e.preventDefault(); card.classList.add("drag-over"); } };
    card.ondragleave = () => card.classList.remove("drag-over");
    card.ondrop = (e) => {
      e.preventDefault();
      const ids = p.drinks.map((x) => x.id);
      const from = ids.indexOf(dragged);
      const to = ids.indexOf(card.dataset.id);
      if (from < 0 || to < 0 || from === to) return;
      moveDrink(p, from, to);
    };
  });
}

/** A link that opens the brew confirmation for one drink: iPhone Shortcuts, NFC tag. */
function openShortcut(p, d) {
  const url = `${location.origin}/#/brew/${p.id}/${d.id}`;
  const m = modal(`<div class="shortcut">
      <div class="confirm-icon" aria-hidden="true">${icon("link")}</div>
      <h2>${esc(tr("sc.title", { title: d.title }))}</h2>
      <p class="muted">${esc(tr("sc.text", { who: `${p.emoji} ${p.name}` }))}</p>
      <div class="row"><input class="search grow" readonly value="${esc(url)}" aria-label="${esc(tr("dm.shortcut"))}"><button class="btn primary" data-act="copy">${esc(tr("sc.copy"))}</button></div>
      <ul class="tips muted small">
        <li><b>${esc(tr("sc.tip_iphone_label"))}</b> ${esc(tr("sc.tip_iphone"))}</li>
        <li><b>${esc(tr("sc.tip_nfc_label"))}</b> ${esc(tr("sc.tip_nfc"))}</li>
        <li>${esc(tr("sc.tip_ip"))}</li>
      </ul></div>`);
  const input = $("input", m);
  $('[data-act="copy"]', m).onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // http:// on a LAN address is not a secure context: no Clipboard API.
      input.select();
      document.execCommand("copy");
    }
    toast(tr("sc.copied"), "ok");
  };
}

function viewStats(el) {
  const range = store.get("jura.statsRange", "30");
  el.innerHTML = `<section class="section-head row"><div class="grow"><div class="stats-title"><h1>${esc(tr("view.stats"))}</h1>
      <button type="button" class="btn ghost tiny" data-act="csv" disabled aria-label="${esc(tr("stats.csv_aria"))}">${icon("download")}CSV</button></div>
      <p class="muted">${esc(tr("stats.intro"))}</p></div>
      <div class="seg range" role="group" aria-label="${esc(tr("stats.range"))}">${[["7", tr("stats.days", { n: 7 })], ["30", tr("stats.days", { n: 30 })], ["all", tr("stats.all")]]
        .map(([k, l]) => `<button type="button" data-range="${k}" class="${k === range ? "on" : ""}" aria-pressed="${k === range}">${esc(l)}</button>`).join("")}</div></section>
    <div class="stats"><div class="skeleton tall"></div></div>`;
  $$("[data-range]", el).forEach((b) => (b.onclick = () => { store.set("jura.statsRange", b.dataset.range); viewStats(el); }));
  api("history")
    .then((entries) => {
      if (!location.hash.startsWith("#/stats")) return;
      S.history = entries;
      drawStats($(".stats", el), entries, range);
      const csv = $('[data-act="csv"]', el);
      csv.disabled = !entries.length;
      csv.onclick = () => exportHistoryCsv(entries);
      api("alerts").then((log) => {
        const html = machineWeekPanel(log, Date.now() / 1000);
        if (html && location.hash.startsWith("#/stats")) ($(".week", el) || $(".kpis", el))?.insertAdjacentHTML("afterend", html);
      }).catch(() => {});
    })
    .catch((e) => { $(".stats", el).innerHTML = `<div class="alert bad"><span class="dot"></span>${esc(e.message)}</div>`; });
}

function drawStats(box, entries, range) {
  const now = Date.now() / 1000;
  const done = entries.filter((e) => e.state === "done");
  if (!done.length) {
    box.innerHTML = `<article class="panel empty"><div class="confirm-icon" aria-hidden="true">${icon("stats")}</div>
      <h3>${esc(tr("stats.empty_title"))}</h3><p class="muted">${esc(tr("stats.empty_text"))}</p>
      <a class="btn primary" href="#/profile">${icon("cup")}${esc(tr("stats.to_coffees"))}</a></article>`;
    return;
  }
  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const since = range === "all" ? 0 : now - Number(range) * 86400;
  const inRange = done.filter((e) => e.ts >= since);
  const failed = entries.filter((e) => e.ts >= since && e.state !== "done").length;
  const count = (from) => done.filter((e) => e.ts >= from).length;
  const kpis = [
    [count(startOfDay.getTime() / 1000), tr("stats.today")],
    [count(now - 7 * 86400), tr("stats.days", { n: 7 })],
    [count(now - 30 * 86400), tr("stats.days", { n: 30 })],
    [done.length, tr("stats.total")],
  ];

  // Who drinks how much: current profile data when it still exists, else the snapshot.
  const people = new Map();
  inRange.forEach((e) => {
    const key = e.profile_id || "guest";
    const cur = S.profiles.find((x) => x.id === e.profile_id);
    const row = people.get(key) || {
      name: cur?.name ?? e.profile_name ?? tr("stats.no_profile"),
      emoji: cur?.emoji ?? e.profile_emoji ?? "👤",
      color: cur?.color ?? e.profile_color ?? "#7c6a5e",
      n: 0,
    };
    row.n += 1;
    people.set(key, row);
  });
  const peopleRows = [...people.values()].sort((a, b) => b.n - a.n);

  const drinks = new Map();
  inRange.forEach((e) => {
    const key = `${e.title}|${e.product}`;
    const row = drinks.get(key) || { title: e.title, product: e.product, n: 0, who: new Set() };
    row.n += 1;
    row.who.add(S.profiles.find((x) => x.id === e.profile_id)?.emoji ?? e.profile_emoji ?? "👤");
    drinks.set(key, row);
  });
  const topDrinks = [...drinks.values()].sort((a, b) => b.n - a.n).slice(0, 6);

  const hours = Array(24).fill(0);
  inRange.forEach((e) => { hours[new Date(e.ts * 1000).getHours()] += 1; });
  const maxHour = Math.max(1, ...hours);
  const peak = hours.indexOf(Math.max(...hours));

  const bars = (rows, label) => {
    const max = Math.max(1, ...rows.map((r) => r.n));
    return rows.map((r, i) => `<div class="bar" style="--w:${(r.n / max) * 100}%;--i:${i}">${label(r)}<div><i></i></div><b>${r.n}</b></div>`).join("");
  };
  const STATE_ICON = { done: icon("check"), cancelled: icon("stop"), error: icon("warn") };
  const recent = entries.slice(-12).reverse();

  const none = `<p class="muted small">${esc(tr("stats.none"))}</p>`;
  box.innerHTML = `<div class="kpis">${kpis.map(([n, l], i) => `<div class="kpi" style="--i:${i}"><strong>${n}</strong><span>${esc(l)}</span></div>`).join("")}</div>
    ${weekPanel(done, now)}
    <div class="dash">
      <article class="panel"><h3>${esc(tr("stats.who"))}</h3><div class="bars people">${inRange.length
        ? bars(peopleRows, (r) => `<span class="who-cell"><span class="avatar xs" style="--c:${esc(r.color)}"><span>${esc(r.emoji)}</span></span>${esc(r.name)}</span>`)
        : none}</div></article>
      <article class="panel span2"><h3>${esc(tr("stats.top"))}</h3><div class="bars">${inRange.length
        ? bars(topDrinks, (r) => `<span title="${esc(drinkLabel(r.product))}">${esc(r.title)} <span class="muted">${[...r.who].map(esc).join("")}</span></span>`)
        : none}</div></article>
      <article class="panel span2"><h3>${esc(tr("stats.hours"))}</h3>
        <p class="muted small">${esc(inRange.length ? tr("stats.peak", { h: peak }) : tr("stats.none"))}${failed ? ` ${esc(tr("stats.failed", { n: failed }))}` : ""}</p>
        <div class="hours" role="img" aria-label="${esc(tr("stats.hours_aria"))}">${hours.map((n, h) => `<i style="--h:${(n / maxHour) * 100}%" class="${n ? "" : "zero"}" title="${h}:00 · ${esc(coffees(n))}"></i>`).join("")}</div>
        <div class="hours-axis" aria-hidden="true"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div></article>
      <article class="panel"><h3>${esc(tr("stats.recent"))}</h3><ul class="recent">${recent.map((e) => {
        const cur = S.profiles.find((x) => x.id === e.profile_id);
        return `<li><span class="avatar xs" style="--c:${esc(cur?.color ?? e.profile_color ?? "#7c6a5e")}"><span>${esc(cur?.emoji ?? e.profile_emoji ?? "👤")}</span></span>
          <span class="grow"><strong>${esc(e.title)}</strong><span class="muted small">${esc(whenLabel(e.ts))}</span></span>
          <span title="${esc(STATE_ICON[e.state] ? tr(`stats.state.${e.state}`) : e.state)}">${STATE_ICON[e.state] ?? "•"}</span></li>`;
      }).join("")}</ul></article>
    </div>`;
}

/** Water refills, grounds and tray emptied in the last 7 days, from the machine message log. */
const CHORES = ["fill_water", "empty_grounds", "empty_tray", "no_beans"];
function machineWeekPanel(log, now) {
  // A message going away after it was shown = the job was done.
  const n = Object.fromEntries(CHORES.map((a) => [a, log.filter((e) => e.alert === a && !e.on && e.ts >= now - 7 * 86400).length]));
  if (!CHORES.some((a) => n[a])) return "";
  return `<article class="panel chores"><div class="week-head"><h3>${esc(tr("chores.title"))}</h3><span class="muted small">${esc(tr("chores.sub"))}</span></div>
    <div class="week-grid">${CHORES.map((a) => `<div><span class="muted small">${esc(tr(`chores.${a}`))}</span><strong>${n[a]}×</strong></div>`).join("")}</div></article>`;
}

/** Most frequent value of `key(e)` among `list`: [label source entry, count] or null. */
function topBy(list, key) {
  const m = new Map();
  list.forEach((e) => { const k = key(e); const r = m.get(k) || { e, n: 0 }; r.n += 1; m.set(k, r); });
  const best = [...m.values()].sort((a, b) => b.n - a.n)[0];
  return best ? [best.e, best.n] : null;
}

/** "This week": the last 7 days against the 7 before, finished brews only. */
function weekPanel(done, now) {
  const week = done.filter((e) => e.ts >= now - 7 * 86400);
  const prev = done.filter((e) => e.ts >= now - 14 * 86400 && e.ts < now - 7 * 86400).length;
  if (!week.length && !prev) return "";
  const diff = week.length - prev;
  const pct = prev ? Math.round((diff / prev) * 100) : null;
  const delta = diff === 0 ? tr("stats.week_same")
    : `${diff > 0 ? "+" : "−"}${Math.abs(diff)}${pct != null ? ` · ${pct > 0 ? "+" : "−"}${Math.abs(pct)}%` : ""}`;
  const fav = topBy(week, (e) => `${e.title}|${e.product}`);
  const who = topBy(week, (e) => e.profile_id || "guest");
  const whoName = who && (S.profiles.find((x) => x.id === who[0].profile_id)?.name ?? who[0].profile_name ?? tr("stats.no_profile"));
  const cell = (label, value) => `<div><span class="muted small">${esc(tr(label))}</span><strong>${value ? esc(value) : "–"}</strong></div>`;
  return `<article class="panel week">
      <div class="week-head"><h3>${esc(tr("stats.week"))}</h3><span class="muted small">${esc(tr("stats.week_vs"))}</span></div>
      <div class="week-main"><strong>${week.length}</strong><span class="muted">${esc(tr("stats.week_unit", { n: week.length }))}</span>
        <span class="week-delta ${diff > 0 ? "up" : diff < 0 ? "down" : ""}">${esc(delta)}</span></div>
      <div class="week-grid">${cell("stats.week_fav", fav && `${fav[0].title} · ${fav[1]}`)}${cell("stats.week_who", who && `${whoName} · ${who[1]}`)}</div>
    </article>`;
}

/** History as CSV, built in the browser from what /api/history returned (BOM so Excel reads UTF-8). */
function exportHistoryCsv(entries) {
  const sep = getLang() === "en" ? "," : ";";
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = (ts) => { const d = new Date(ts * 1000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["csv.time", "csv.profile", "csv.coffee", "csv.drink", "csv.result"].map((k) => tr(k))];
  entries.forEach((e) => {
    const name = S.profiles.find((x) => x.id === e.profile_id)?.name ?? e.profile_name ?? tr("stats.no_profile");
    const state = ["done", "cancelled", "error"].includes(e.state) ? tr(`stats.state.${e.state}`) : e.state;
    rows.push([stamp(e.ts), name, e.title, drinkLabel(e.product), state]);
  });
  const body = "\ufeff" + rows.map((r) => r.map(q).join(sep)).join("\r\n") + "\r\n";
  const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
  const d = new Date();
  const a = Object.assign(document.createElement("a"), { href: url, download: `openjura-${tr("csv.file")}-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.csv` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  // The server only hands out the newest READ_LIMIT (5000) lines.
  toast(entries.length >= 5000 ? tr("csv.limited", { n: entries.length }) : tr("csv.done", { n: entries.length }), "ok");
}

function viewMenu(el) {
  el.innerHTML = `${kawySwitch("menu")}<section class="section-head menu-head"><h1>${esc(tr("menu.title"))}</h1>
    <p class="muted">${esc(tr("menu.intro", { model: S.meta.machine_type }))}</p></section>
    <div class="menu-grid">${Object.keys(S.products).map((n, i) => {
      const prod = S.products[n];
      return `<article class="menu-card" style="--i:${i}" data-p="${n}">
        <div class="drink-art">${drinkSVG(n, prod, {})}</div>
        <span class="kicker">${esc(drinkTag(n))}</span>
        <h3>${esc(drinkLabel(n))}</h3>
        <div class="row center">
          <button class="btn primary" data-act="brew">${icon("cup")}${esc(tr("drink.brew"))}</button>
          <button class="btn ghost" data-act="custom">${icon("settings")}${esc(tr("menu.custom"))}</button>
          <button class="icon-btn" data-act="order" aria-label="${esc(tr("order.add_aria", { title: drinkLabel(n) }))}" title="${esc(tr("order.add"))}">${icon("receipt")}</button>
        </div></article>`;
    }).join("")}</div>`;
  $$(".menu-card", el).forEach((c) => {
    $('[data-act="brew"]', c).onclick = () => brew({ product: c.dataset.p, profile_id: S.profileId || undefined });
    $('[data-act="custom"]', c).onclick = () => openEditor({ productName: c.dataset.p });
    $('[data-act="order"]', c).onclick = () => addToOrder(orderFromProduct(c.dataset.p));
  });
}

function ringSvg(pct, label, sub) {
  const valid = pct != null && pct <= 100;
  const v = valid ? pct : 0;
  const color = !valid ? "var(--muted)" : v >= 80 ? "var(--bad)" : v >= 50 ? "var(--warn)" : "var(--ok)";
  return `<div class="gauge"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" class="ring-bg"/>
    <circle cx="60" cy="60" r="50" class="ring-fg" pathLength="100" style="--to:${100 - v};stroke:${color}"/></svg>
    <div class="gauge-val"><strong>${valid ? `${v}%` : "—"}</strong><span>${esc(label)}</span></div>
    ${sub ? `<p class="muted small">${esc(sub)}</p>` : ""}</div>`;
}

async function viewMachine(el) {
  if (!S.meta.paired) return unpairedView(el, tr("machine.title"), tr("machine.unpaired"));
  const d = S.meta.device || {};
  const name = deviceName();
  const h3 = (k) => `<h3>${esc(tr(k))}</h3>`;
  el.innerHTML = `<section class="section-head row machine-head"><div><h1>${esc(tr("machine.title"))}</h1>
      <p class="muted">${esc(name ? `${tr("common.quoted", { text: name })} · ` : "")}${esc(S.meta.address)} · ${esc(S.meta.machine_type)}${d.fw ? ` · ${esc(d.fw)}` : ""}</p></div>
      <div class="row end grow"><button class="btn ghost" data-act="refresh" aria-label="${esc(tr("machine.refresh"))}">${icon("refresh")}<span class="btn-label">${esc(tr("machine.refresh"))}</span></button></div></section>
    <div class="dash">
      <article class="panel span3">${h3("machine.alerts")}<div class="alerts"><div class="skeleton"></div></div></article>
      <article class="panel span2">${h3("machine.wear")}<div class="gauges"><div class="skeleton"></div></div><div class="forecast"></div></article>
      <article class="panel span3 beans-panel">${h3("beans.title")}<div class="beans-body"><div class="skeleton"></div></div></article>
      <article class="panel">${h3("machine.quick")}<div class="quick">
        <p class="muted small quick-label">${esc(tr("machine.panel"))}</p>
        <div class="quick-pair" role="group" aria-label="${esc(tr("machine.panel"))}">
          <button class="btn ghost" data-cmd="lock">${icon("lock")}${esc(tr("machine.lock"))}</button>
          <button class="btn ghost" data-cmd="unlock">${icon("unlock")}${esc(tr("machine.unlock"))}</button>
        </div>
        <button class="btn ghost" data-cmd="cancel">${icon("stop")}${esc(tr("machine.cancel_step"))}</button>
        <button class="btn ghost" data-cmd="restart">${icon("refresh")}${esc(tr("machine.restart"))}</button>
        <button class="btn ghost" data-cmd="power-off">${icon("power")}${esc(tr("machine.standby"))}</button>
      </div></article>
      <article class="panel span2">${h3("machine.drink_stats")}<div class="bars"><div class="skeleton"></div></div></article>
      <article class="panel">${h3("machine.counters")}<div class="counters"><div class="skeleton"></div></div></article>
      <article class="panel span3">${h3("alog.title")}<ul class="alog"><li class="skeleton"></li></ul></article>
      <article class="panel span3">${h3("machine.device")}<dl class="kv">
        ${[["dev.name", name], ["dev.fw", d.fw], ["dev.hw", d.hw], ["dev.article", d.article], ["dev.number", d.machine_number], ["dev.production", d.production], ["dev.profile", S.meta.machine_type], ["dev.mode", tr(S.meta.mode === "simulator" ? "dev.mode_sim" : "dev.mode_real")]]
          .filter(([, v]) => v != null && v !== "").map(([k, v]) => `<dt>${esc(tr(k))}</dt><dd>${esc(v)}</dd>`).join("")}
      </dl></article>
    </div>`;
  $('[data-act="refresh"]', el).onclick = () => viewMachine(el);
  $$("[data-cmd]", el).forEach((b) => (b.onclick = () => runCommand(b.dataset.cmd, [])));
  api("alerts").then((log) => drawAlertLog($(".alog", el), log)).catch((e) => { $(".alog", el).innerHTML = `<li class="muted small">${esc(e.message)}</li>`; });

  try {
    const info = (await api("read/info")).value;
    S.info = info;
    const st = info.status;
    rememberStatus(st);
    $(".alerts", el).innerHTML = st.active_alerts.length
      ? st.active_alerts.map((a) => `<div class="alert ${ALERT_LEVEL(a)}"><span class="dot"></span>${esc(t.alert(a))}
          ${st.alert_processes?.[a] ? `<button class="btn tiny" data-proc="${esc(st.alert_processes[a])}">${esc(tr("machine.run_process", { process: processName(st.alert_processes[a]) }))}</button>` : ""}</div>`).join("")
      : `<div class="alert ok"><span class="dot"></span>${esc(tr("machine.no_alerts"))}</div>`;
    $$("[data-proc]", el).forEach((b) => (b.onclick = () => { location.hash = "#/care"; }));
    const mp = info.maintenance_percent;
    $(".gauges", el).innerHTML = ["cleaning", "filter_change", "descale"]
      .map((k) => ringSvg(mp[k], tr(`gauge.${k}`), mp[k] > 100 ? tr("gauge.na") : "")).join("");
    const mc = info.maintenance_counters;
    $(".counters", el).innerHTML = `<dl class="kv">${["cleaning", "filter_change", "descale", "cappu_rinse", "coffee_rinse", "cappu_clean"]
      .map((k) => `<dt>${esc(tr(`counter.${k}`))}</dt><dd>${mc[k] ?? "—"}</dd>`).join("")}</dl>`;
  } catch (e) {
    $(".alerts", el).innerHTML = `<div class="alert bad"><span class="dot"></span>${esc(e.message)}</div>`;
    $(".gauges", el).innerHTML = $(".counters", el).innerHTML = "";
  }
  try {
    const br = (await api("read/brews")).value;
    const rows = Object.entries(br.by_name).filter(([n]) => S.products[n] || br.by_name[n] > 0).sort((a, b) => b[1] - a[1]);
    const max = Math.max(1, ...rows.map(([, v]) => v));
    $(".bars", el).innerHTML = `<p class="big-num">${br.total}<span class="muted small"> ${esc(tr("machine.total"))}</span></p>` +
      rows.map(([n, v], i) => `<div class="bar" style="--w:${(v / max) * 100}%;--i:${i}"><span>${esc(drinkLabel(n))}</span><div><i></i></div><b>${v}</b></div>`).join("");
  } catch (e) {
    $(".bars", el).innerHTML = `<p class="muted">${esc(e.message)}</p>`;
  }
  // The reads above fed the server's estimates: fetch them now.
  await loadMeters(true);
  drawMeters(el);
}

// ---------------------------------------------------------------------------
// estimates: maintenance forecast and beans left (the server learns them from reads)
// ---------------------------------------------------------------------------
const MAINT = ["cleaning", "filter_change", "descale"];
const BEANS_LOW_G = 60;

async function loadMeters(force = false) {
  if (!S.meta?.paired) return null;
  if (!force && S.meters && Date.now() - S.meters.at < 120000) return S.meters;
  try {
    S.meters = { ...(await api("meters")), at: Date.now() };
  } catch { /* keep what we had */ }
  return S.meters;
}

/** The forecast line for one maintenance kind, or null when nothing useful can be said. */
function forecastText(k, f) {
  if (!f) return null;
  if (f.percent != null && f.percent >= 100) return tr("meter.due_now", { what: tr(`gauge.${k}`) });
  if (f.days == null) return null;
  return tr("meter.due_in", { what: tr(`gauge.${k}`), when: tr("meter.days", { n: Math.max(1, Math.round(f.days)) }) });
}

function beansText(b) {
  if (!b || b.grams == null) return null;
  if (b.grams <= 0) return tr("beans.empty");
  if (b.days_left != null) return tr("beans.days_left", { when: tr("beans.days", { n: Math.max(1, Math.round(b.days_left)) }) });
  return tr("beans.grams_left", { g: Math.round(b.grams) });
}

const beansLow = (b) => b && b.grams != null && (b.grams <= BEANS_LOW_G || (b.days_left != null && b.days_left < 3));

function drawMeters(el) {
  const m = S.meters;
  const fc = $(".forecast", el);
  if (fc) {
    const lines = MAINT.map((k) => [k, forecastText(k, m?.forecast?.[k])]).filter(([, t]) => t);
    fc.innerHTML = lines.length
      ? `<ul class="fc-list">${lines.map(([k, t]) => `<li class="${(m.forecast[k].days ?? 0) < 3 ? "soon" : ""}">${icon("clock")}<span>${esc(t)}</span></li>`).join("")}</ul>
         <p class="muted small">${esc(tr("meter.estimate"))}</p>`
      : `<p class="muted small">${esc(tr("meter.learning"))}</p>`;
  }
  const box = $(".beans-body", el);
  if (!box) return;
  const b = m?.beans;
  const pct = b?.grams != null && b.filled_grams ? Math.max(0, Math.min(100, (b.grams / b.filled_grams) * 100)) : null;
  box.innerHTML = `${b?.grams != null ? `<div class="beans-main"><strong>${esc(beansText(b))}</strong>
      <span class="muted small">${esc(tr("beans.of", { g: Math.round(Math.max(0, b.grams)), total: Math.round(b.filled_grams ?? 0) }))}</span></div>
      ${pct != null ? `<div class="beans-bar${beansLow(b) ? " low" : ""}"><i style="--w:${pct}%"></i></div>` : ""}
      <p class="muted small">${esc(tr("beans.estimate", { pct: Math.round((b.factor ?? 1) * 100) }))}${b.per_day ? ` · ${esc(tr("beans.per_day", { g: Math.round(b.per_day) }))}` : ""}</p>`
    : `<p class="muted small">${esc(tr("beans.start"))}</p>`}
    <div class="row wrap"><button type="button" class="btn primary" data-act="refill">${icon("plus")}${esc(tr("beans.refill"))}</button>
      ${b?.grams != null ? `<button type="button" class="btn ghost" data-act="factor">${icon("edit")}${esc(tr("beans.correct"))}</button>` : ""}</div>`;
  $('[data-act="refill"]', box).onclick = () => refillSheet(() => drawMeters(el));
  $('[data-act="factor"]', box)?.addEventListener("click", () => factorSheet(() => drawMeters(el)));
}

async function saveBeans(path, body, done) {
  try {
    S.meters = { ...(await api(path, { method: "POST", body })), at: Date.now() };
    toast(tr("beans.saved"), "ok");
    done?.();
  } catch (e) { toast(e.message, "error"); }
}

function refillSheet(done) {
  actionSheet({
    title: tr("beans.refill_title"),
    sub: esc(tr("beans.refill_sub")),
    items: [
      ...[250, 500, 1000].map((g) => ({ icon: icon("plus"), label: tr("beans.pack", { g }), run: () => saveBeans("beans/refill", { grams: g }, done) })),
      {
        icon: icon("edit"), label: tr("beans.custom"),
        run: () => {
          const m = modal(`<form class="action-sheet beans-form"><h2>${esc(tr("beans.custom"))}</h2>
            <label class="field"><span>${esc(tr("beans.custom_label"))}</span><input name="g" type="number" inputmode="numeric" min="10" max="5000" step="1" required value="${S.meters?.beans?.filled_grams ?? 500}"></label>
            <button class="btn primary order-go">${esc(tr("common.save"))}</button></form>`, { sheet: true });
          $("form", m).onsubmit = (e) => { e.preventDefault(); m.close(); saveBeans("beans/refill", { grams: Number(e.target.g.value) }, done); };
          setTimeout(() => $("input", m).select(), 50);
        },
      },
    ],
  });
}

const FACTORS = [0.8, 0.9, 1, 1.15, 1.3];
function factorSheet(done) {
  const cur = S.meters?.beans?.factor ?? 1;
  actionSheet({
    title: tr("beans.correct_title"),
    sub: esc(tr("beans.correct_sub")),
    items: FACTORS.map((f) => ({
      icon: Math.abs(f - cur) < 0.01 ? icon("check") : "",
      label: f === 1 ? tr("beans.factor_std") : tr(f < 1 ? "beans.factor_less" : "beans.factor_more", { pct: Math.round(Math.abs(f - 1) * 100) }),
      run: () => saveBeans("beans/factor", { factor: f }, done),
    })),
  });
}

/** Chips on Moje kawy: maintenance due within 3 days, beans running out. Tap: Ekspres. */
function renderMeterChips() {
  const slot = $(".meter-slot");
  if (!slot) return;
  const m = S.meters;
  const chips = [];
  MAINT.forEach((k) => {
    const f = m?.forecast?.[k];
    if (f && f.percent < 100 && f.days != null && f.days < 3) chips.push(forecastText(k, f));
  });
  if (beansLow(m?.beans)) chips.push(beansText(m.beans));
  slot.innerHTML = chips.length ? `<div class="meter-chips">${chips.map((c) => `<a class="meter-chip" href="#/machine">${icon("clock")}<span>${esc(c)}</span></a>`).join("")}</div>` : "";
}

/** "Ostatnie komunikaty": newest first, what came and went. */
function drawAlertLog(box, log) {
  if (!box) return;
  const rows = log.slice(-12).reverse();
  box.innerHTML = rows.length
    ? rows.map((e) => `<li class="${e.on ? ALERT_LEVEL(e.alert) : "off"}"><span class="dot"></span>
        <span class="grow">${esc(t.alert(e.alert))}<span class="muted small"> · ${esc(tr(e.on ? "alog.on" : "alog.off"))}</span></span>
        <span class="muted small">${esc(whenLabel(e.ts))}</span></li>`).join("")
    : `<li class="muted small">${esc(tr("alog.empty"))}</li>`;
}

// "Uruchom czyszczenie" / "Start cleaning", but German nouns keep their capital: "Reinigung starten".
const processName = (p) => (getLang() === "de" ? t.process(p)[0] : t.process(p)[0].toLowerCase());

const PROCESS_COMMAND = {
  cleaning: "clean", descale: "descale", filter_change: "filter-change",
  cappu_rinse: "cappu-rinse", cappu_clean: "cappu-clean",
};

function unpairedView(el, title, text) {
  el.innerHTML = `<section class="section-head"><h1>${esc(title)}</h1><p class="muted">${esc(text)}</p></section>${pairCTA()}`;
  bindPairButtons(el);
}

function viewCare(el) {
  if (!S.meta.paired) return unpairedView(el, tr("view.care"), tr("care.unpaired"));
  if (!S.info) api("read/info").then((r) => { S.info = r.value; rememberStatus(r.value.status); if (location.hash.startsWith("#/care")) viewCare(el); }).catch(() => {});
  el.innerHTML = `<section class="section-head"><h1>${esc(tr("view.care"))}</h1>
    <p class="muted">${esc(tr("care.intro"))}</p></section>
    <div class="care-list">${S.meta.processes.map((p) => ({ p, alerting: !!(S.info?.status?.alert_processes && Object.values(S.info.status.alert_processes).includes(p)) }))
      .sort((a, b) => b.alerting - a.alerting).map(({ p, alerting }, i) => {
      const [name, desc] = t.process(p);
      return `<article class="care-row ${alerting ? "alerting" : ""}" style="--i:${i}" data-p="${p}">
        <span class="care-ico" aria-hidden="true">${icon(PROCESS_ICON[p] ?? "care")}</span>
        <div class="care-text">${alerting ? `<span class="kicker">${esc(tr("care.asks"))}</span>` : ""}<h3>${esc(name)}</h3><p class="muted small">${esc(desc)}</p></div>
        <button class="btn ${alerting ? "primary" : "ghost"}" data-act="start">${esc(tr("common.run"))}</button></article>`;
    }).join("")}</div>
    <article class="panel pair-cta"><span class="care-ico" aria-hidden="true">${icon("eye")}</span>
      <div class="grow"><h3>${esc(tr("care.running_title"))} ${expBadge()}</h3>
      <p class="muted small">${esc(tr("care.running_text"))}</p></div>
      <button class="btn ghost" data-act="watch">${icon("eye")}${esc(tr("care.watch"))}</button></article>`;
  $$(".care-row", el).forEach((c) => {
    $('[data-act="start"]', c).onclick = async () => {
      const p = c.dataset.p;
      const res = await runCommand(PROCESS_COMMAND[p] || "process-start", PROCESS_COMMAND[p] ? [] : [p]);
      if (res) processWizard(p);
    };
  });
  $('[data-act="watch"]', el).onclick = () => processWizard(null);
}

/**
 * Step-by-step maintenance: follows the machine's process states (process-watch)
 * and offers "done" when the machine waits for the user. Experimental: the
 * interactive steps were reverse-engineered and tested on the simulator only.
 */
function processWizard(proc) {
  const [name] = proc ? t.process(proc) : [tr("wizard.running")];
  let open = true;
  let last = null;
  let steps = 0;
  const m = modal(`<div class="wizard">
      <header class="wiz-head"><span class="care-ico wiz-icon" aria-hidden="true">${icon(proc ? (PROCESS_ICON[proc] ?? "settings") : "settings")}</span>
        <div><h2>${esc(name)}</h2>${expBadge()}</div></header>
      <div class="wiz-bar"><i></i></div>
      <p class="wiz-step" aria-live="polite">${esc(tr("wizard.waiting"))}</p>
      <p class="muted small wiz-hint">${esc(tr("wizard.hint"))}</p>
      <div class="brew-log wiz-log"></div>
      <div class="wiz-actions">
        <button class="btn primary hidden" data-act="accept">${icon("check")}${esc(tr("wizard.accept"))}</button>
        <button class="btn ghost" data-act="next">${esc(tr("wizard.next"))}</button>
        <button class="btn danger ghost" data-act="cancel">${icon("stop")}${esc(tr("common.stop"))}</button>
      </div>
      <button class="wiz-skip" data-act="skip">${esc(tr("wizard.skip_quality"))}</button>
    </div>`, { onClose: () => { open = false; } });
  $(".modal", m).classList.add("full");

  const send = async (cmd) => {
    try {
      return await api("command", { method: "POST", body: { name: cmd, args: [], confirm: true, timeout: 12 } });
    } catch (e) { toast(e.message, "error"); return null; }
  };
  const finish = (text, ok) => {
    open = false;
    $(".wiz-step", m).textContent = text;
    $(".wiz-bar i", m).style.width = ok ? "100%" : $(".wiz-bar i", m).style.width;
    m.querySelector(".wizard").classList.add(ok ? "done" : "stopped");
    $(".wiz-actions", m).innerHTML = `<button class="btn primary" data-act="close">${esc(tr("common.close"))}</button>`;
    $(".wiz-skip", m).remove();
    $('[data-act="close"]', m).onclick = () => m.close();
    S.info = null;
    if (ok) toast(tr("wizard.finished_toast", { name }), "ok");
  };
  $('[data-act="accept"]', m).onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    if (await send("process-accept")) btn.classList.add("hidden");
    btn.disabled = false;
  };
  // Skipping a step the machine asks for (tablet, tray, …) deserves a second look.
  const confirmSkip = async (cmd, title) => {
    const ok = await confirmAction({
      title,
      danger: tr("wizard.skip_danger"),
      cta: tr("wizard.skip_cta"),
    });
    if (ok) send(cmd);
  };
  $('[data-act="next"]', m).onclick = () => confirmSkip("process-next", tr("wizard.next_title"));
  $('[data-act="skip"]', m).onclick = () => confirmSkip("skip-quality-step", tr("wizard.skip_title"));
  $('[data-act="cancel"]', m).onclick = async () => { if (await send("cancel")) finish(tr("wizard.stopped"), false); };

  const show = () => {
    if (!last) return;
    $(".wiz-step", m).textContent = t.step(last);
    // Most steps carry no percentage: advance by the number of steps seen instead.
    const pct = last.percent != null ? last.percent : Math.min(90, steps * 14);
    $(".wiz-bar i", m).style.width = `${Math.max(3, Math.min(100, pct))}%`;
    $('[data-act="accept"]', m).classList.toggle("hidden", !last.needs_confirmation);
  };

  // Nothing running: stop watching after ~25 s instead of holding the machine.
  const IDLE_WINDOWS = 5;
  const watch = async () => {
    let idle = 0;
    while (open) {
      let res;
      try {
        res = await api("command", { method: "POST", body: { name: "process-watch", args: ["5"], timeout: 12 } });
      } catch (e) {
        if (!open) break;
        $(".wiz-step", m).textContent = e.message;
        await sleep(2500);
        continue;
      }
      if (!open) break;
      const v = res.value || {};
      if (!last && !(v.steps || []).length && ++idle >= IDLE_WINDOWS) {
        $(".wiz-step", m).textContent = tr("wizard.idle");
        const again = document.createElement("button");
        again.className = "btn primary";
        again.innerHTML = `${icon("refresh")}${esc(tr("wizard.check_again"))}`;
        again.onclick = () => { again.remove(); $(".wiz-step", m).textContent = tr("wizard.waiting"); watch(); };
        $(".wiz-actions", m).prepend(again);
        return;
      }
      for (const step of v.steps || []) {
        if (!last || step.state_code !== last.state_code) {
          $(".wiz-log", m).insertAdjacentHTML("beforeend", `<span class="step">${esc(t.step(step))}</span>`);
          steps += 1;
        }
        last = step;
      }
      show();
      if (v.cancelled) return finish(tr("wizard.cancelled_on_machine"), false);
      if (v.completed || last?.terminal) return finish(last ? t.step(last) : tr("wizard.finished"), true);
    }
  };
  watch();
}

function backupPanel() {
  return `<article class="panel backup"><h3>${esc(tr("backup.title"))}</h3>
    <p class="muted small">${esc(tr("backup.text"))}</p>
    <div class="row wrap"><a class="btn ghost" href="/api/profiles/export" download>${icon("download")}${esc(tr("backup.download"))}</a>
      <label class="btn ghost file-btn">${icon("upload")}${esc(tr("backup.upload"))}<input type="file" accept="application/json,.json" hidden></label></div>
    <div class="auto-backups"><div class="abk-head"><h4>${esc(tr("abk.title"))}</h4>
      <button type="button" class="btn ghost tiny" data-act="abk-now">${icon("plus")}${esc(tr("abk.now"))}</button></div>
      <p class="muted small">${esc(tr("abk.text"))}</p><ul class="abk-list"><li class="skeleton"></li></ul></div></article>`;
}

function drawAutoBackups(el) {
  const list = $(".abk-list", el);
  if (!list) return;
  const tag = LOCALES[getLang()].tag;
  api("backups").then((items) => {
    list.innerHTML = items.length ? items.map((b) => `<li data-name="${esc(b.name)}">
        <span class="grow"><strong>${esc(new Date(b.created * 1000).toLocaleDateString(tag, { weekday: "short", day: "numeric", month: "short" }))}</strong>
          <span class="muted small">${esc(new Date(b.created * 1000).toLocaleTimeString(tag, { hour: "2-digit", minute: "2-digit" }))} · ${Math.max(1, Math.round(b.size / 1024))} KB</span></span>
        <a class="icon-btn" href="/api/backups/${encodeURIComponent(b.name)}" download aria-label="${esc(tr("abk.download"))}" title="${esc(tr("abk.download"))}">${icon("download")}</a>
        <button type="button" class="btn ghost tiny" data-act="abk-restore">${esc(tr("abk.restore"))}</button></li>`).join("")
      : `<li class="muted small">${esc(tr("abk.none"))}</li>`;
    $$('[data-act="abk-restore"]', list).forEach((btn) => (btn.onclick = async () => {
      const li = btn.closest("li");
      const name = li.dataset.name;
      const when = $("strong", li).textContent;
      const ok = await confirmAction({
        title: tr("abk.restore_title", { when }),
        danger: tr("abk.restore_danger"),
        icon: icon("refresh"), cta: tr("abk.restore"),
      });
      if (!ok) return;
      try {
        const res = await api(`backups/${encodeURIComponent(name)}/restore`, { method: "POST", body: { confirm: true } });
        toast(tr("backup.loaded", { profiles: res.profiles, drinks: res.drinks }), "ok");
        await loadProfiles();
        render();
      } catch (e) { toast(e.message, "error"); }
    }));
  }).catch((e) => { list.innerHTML = `<li class="muted small">${esc(e.message)}</li>`; });
  $('[data-act="abk-now"]', el).onclick = async () => {
    try {
      await api("backups", { method: "POST" });
      toast(tr("abk.made"), "ok");
      drawAutoBackups(el);
    } catch (e) { toast(e.message, "error"); }
  };
}

function bindBackup(el) {
  drawAutoBackups(el);
  const input = $(".backup input[type=file]", el);
  input.onchange = async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      return toast(tr("backup.bad_json"), "error");
    }
    const n = Array.isArray(data?.profiles) ? data.profiles.length : 0;
    if (!n) return toast(tr("backup.no_profiles"), "error");
    const run = async (mode) => {
      try {
        const res = await api("profiles/import", { method: "POST", body: { mode, data } });
        toast(tr("backup.loaded", { profiles: res.profiles, drinks: res.drinks }), "ok");
        await loadProfiles();
        render();
      } catch (e) { toast(e.message, "error"); }
    };
    actionSheet({
      title: tr("backup.ask", { profiles: tr("count.profiles", { n }) }),
      sub: esc(file.name),
      items: [
        { icon: icon("plus"), label: tr("backup.merge"), run: () => run("merge") },
        {
          icon: icon("refresh"), label: tr("backup.replace"), danger: true,
          run: async () => {
            const ok = await confirmAction({
              title: tr("backup.replace_title"),
              danger: tr("backup.replace_danger", { n: S.profiles.length }),
              icon: icon("refresh"), cta: tr("backup.replace_cta"),
            });
            if (ok) run("replace");
          },
        },
      ],
    });
  };
}

/** Panel language, kept on this device (each household member's phone can differ). */
function langPanel() {
  const cur = getLang();
  return `<article class="panel lang-panel"><div class="pair-icon" aria-hidden="true">${icon("globe")}</div>
    <div class="grow"><h3>${esc(tr("settings.lang_title"))}</h3><p class="muted small">${esc(tr("settings.lang_text"))}</p></div>
    <div class="seg" role="group" aria-label="${esc(tr("settings.lang_title"))}">${Object.entries(LOCALES)
      .map(([k, l]) => `<button type="button" lang="${k}" data-lang="${k}" class="${k === cur ? "on" : ""}" aria-pressed="${k === cur}">${esc(l.name)}</button>`).join("")}</div></article>`;
}

function bindLang(el) {
  $$("[data-lang]", el).forEach((b) => (b.onclick = () => { setLang(b.dataset.lang); applyLang(); }));
}

/** Redraw everything that carries text after a language switch, without a reload. */
function applyLang() {
  renderNav();
  renderMode();
  renderProfileSwitch();
  renderBadges();
  pollGateway();
  render();
}

async function viewSettings(el) {
  if (!S.meta.paired) {
    unpairedView(el, tr("settings.title"), tr("settings.unpaired"));
    $(".section-head", el).insertAdjacentHTML("afterend", langPanel() + signalPanel() + simPanel() + setupPanel());
    el.insertAdjacentHTML("beforeend", backupPanel());
    bindSim(el);
    bindPairButtons(el);
    bindLang(el);
    bindSignal(el);
    return bindBackup(el);
  }
  const wifi = [["set-name", "wifi.name"], ["set-pin", "wifi.pin"], ["set-ssid", "wifi.ssid"], ["set-password", "wifi.password"]];
  el.innerHTML = `<section class="section-head"><h1>${esc(tr("settings.title"))}</h1>
    <p class="muted">${esc(tr("settings.intro"))}</p></section>
    ${langPanel()}
    ${signalPanel()}
    ${simPanel()}
    <div class="settings-grid"><div class="skeleton tall"></div></div>
    <article class="panel wifi"><h3>${esc(tr("settings.wifi"))}</h3>
      <p class="muted small">${esc(tr("settings.wifi_text"))}</p>
      <div class="wifi-grid">
        ${wifi.map(([c, k]) => `<form class="inline-form" data-cmd="${c}"><label class="field"><span>${esc(tr(k))}</span>
            <input ${c === "set-password" ? 'type="password"' : ""} required maxlength="64" placeholder="${esc(tr(`${k}_ph`))}"></label>
            <button class="btn ghost">${esc(tr("common.save"))}</button></form>`).join("")}
      </div></article>
    ${S.meta.can_pair ? `<article class="panel pair-cta">
      <div class="pair-icon" aria-hidden="true">${icon("link")}</div>
      <div class="grow"><h3>${esc(tr("settings.pairing"))}</h3><p class="muted small">${esc(tr("settings.paired_as", { label: S.meta.label, address: S.meta.address }))}</p></div>
      <button class="btn ghost" data-act="pair-open">${icon("link")}${esc(tr("pair.title_again"))}</button></article>` : ""}
    ${setupPanel()}
    ${backupPanel()}`;
  bindSim(el);
  bindPairButtons(el);
  bindBackup(el);
  bindLang(el);
  bindSignal(el);
  $$(".inline-form", el).forEach((f) => (f.onsubmit = async (e) => {
    e.preventDefault();
    const res = await runCommand(f.dataset.cmd, [$("input", f).value]);
    if (res) $("input", f).value = "";
  }));
  let readings = [];
  try {
    readings = (await api("read/settings")).value.readings;
  } catch (e) {
    $(".settings-grid", el).innerHTML = `<div class="alert bad"><span class="dot"></span>${esc(e.message)}</div>`;
    return;
  }
  const byName = Object.fromEntries(readings.map((r) => [r.name, r]));
  const cur = (st) => {
    const r = byName[st.name] || {};
    let current = r.item;
    if (st.kind === "step_slider" && r.raw) current = parseInt(r.raw, 16);
    return { r, current };
  };
  const shown = (st, r, current) => (current != null ? (st.kind === "step_slider" ? current : t.item(current)) : r.raw ? `0x${r.raw}` : "?");
  const sliders = S.meta.settings.filter((st) => st.kind === "step_slider");
  const choices = S.meta.settings.filter((st) => st.kind !== "step_slider");
  $(".settings-grid", el).innerHTML = sliders.map((st, i) => {
    const { r, current } = cur(st);
    return `<article class="setting" style="--i:${i}" data-name="${st.name}"><h3>${esc(t.setting(st.name))}</h3>
      <p class="muted small">${esc(tr("settings.now"))} <b>${esc(shown(st, r, current))}</b></p>
      <div class="setting-input"><input type="range" aria-label="${esc(t.setting(st.name))}" min="${st.minimum}" max="${st.maximum}" step="${st.step || 1}" value="${current ?? st.minimum}"><output>${current ?? "?"}</output></div>
      <button class="btn ghost" disabled>${esc(tr("common.save"))}</button></article>`;
  }).join("") + (choices.length ? `<div class="panel setting-list">${choices.map((st) => {
    const { r, current } = cur(st);
    return `<button type="button" class="setting-row" data-name="${st.name}"><span class="setting-name">${esc(t.setting(st.name))}</span><span class="setting-val">${esc(shown(st, r, current))}</span>${icon("chev")}</button>`;
  }).join("")}</div>` : "");
  $$(".setting", el).forEach((card) => {
    const ctl = $("input", card);
    const btn = $("button", card);
    const out = $("output", card);
    ctl.oninput = () => { btn.disabled = false; out.textContent = ctl.value; };
    btn.onclick = async () => {
      const res = await runCommand("setting", [card.dataset.name, ctl.value]);
      if (res) { toast(tr("settings.saved"), "ok"); viewSettings(el); }
    };
  });
  // A choice opens a sheet with the options. Saving still goes through runCommand, which asks for confirmation.
  $$(".setting-row", el).forEach((row) => {
    const st = S.meta.settings.find((x) => x.name === row.dataset.name);
    const { current } = cur(st);
    row.onclick = () => {
      let picked = current;
      const m = modal(`<div class="action-sheet"><h2>${esc(t.setting(st.name))}</h2>
        <div class="sheet-list">${st.items.map((it) => `<button type="button" class="sheet-item opt${it.name === current ? " on" : ""}" data-v="${esc(it.name)}" aria-pressed="${it.name === current}">
          <span class="ico" aria-hidden="true">${it.name === current ? icon("check") : ""}</span><span>${esc(t.item(it.name))}</span></button>`).join("")}</div>
        <button type="button" class="btn primary order-go" data-act="save" disabled>${esc(tr("common.save"))}</button></div>`, { sheet: true });
      const save = $('[data-act="save"]', m);
      $$(".opt", m).forEach((b) => (b.onclick = () => {
        picked = b.dataset.v;
        $$(".opt", m).forEach((x) => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); $(".ico", x).innerHTML = on ? icon("check") : ""; });
        save.disabled = picked === current;
      }));
      save.onclick = async () => {
        m.close();
        const res = await runCommand("setting", [st.name, picked]);
        if (res) { toast(tr("settings.saved"), "ok"); viewSettings(el); }
      };
    };
  });
}

function viewAdvanced(el) {
  if (!S.meta.paired) return unpairedView(el, tr("adv.title"), tr("adv.unpaired"));
  const cmds = S.meta.commands;
  const group = (c) => (c.unsupported ? "unsupported" : c.destructive ? "destructive" : "read");
  const groups = ["read", "destructive", "unsupported"].filter((g) => cmds.some((c) => group(c) === g));
  let active = "read";
  el.innerHTML = `<section class="section-head"><h1>${esc(tr("adv.title"))}</h1>
      <p class="muted">${trh("adv.intro", { n: cmds.length }, { badge: expBadge() })}</p></section>
    <div class="adv-tools"><span class="search-wrap">${icon("search")}<input class="search" aria-label="${esc(tr("adv.search"))}" placeholder="${esc(tr("adv.search"))}" type="search"></span>
      <div class="adv-pills" role="group">${groups.map((g) => `<button type="button" class="toggle" data-g="${g}">${esc(tr(`adv.pill.${g}`))}</button>`).join("")}</div></div>
    <div class="cmd-list panel">${cmds.map((c) => `<details class="cmd" data-name="${c.name}" data-group="${group(c)}"><summary>
          <span class="cmd-main"><span class="cmd-name"><code>${esc(c.name)}</code>${c.experimental ? `<span class="badge exp">${esc(tr("common.experimental_short"))}</span>` : ""}${c.dynamic ? `<span class="badge">${esc(tr("adv.write"))}</span>` : ""}</span>
          <span class="muted small">${esc(c.description)}</span></span>${icon("chev")}</summary>
          <form class="cmd-form">${c.arguments.map((a) => `<label class="field small"><span>${esc(a.name)}${a.optional ? ` ${esc(tr("common.optional"))}` : ""}</span>
            <input name="${esc(a.name)}" ${a.optional ? "" : "required"} placeholder="${esc(a.help)}"></label>`).join("")}
            ${c.unsupported ? `<p class="muted small">${esc(trOpt(`cmd.unsupported.${c.name}`) ?? c.unsupported)}</p>` : c.job_only ? `<button type="button" class="btn primary" data-act="editor">${esc(tr("adv.open_editor"))}</button>` : `<button class="btn ${c.destructive ? "danger" : "primary"}">${esc(tr("common.run"))}</button>`}
          </form></details>`).join("")}</div>`;
  // The console is docked above the tab bar. It lives on <body> like the order button, because the
  // view's enter animation would otherwise make it scroll with the page; render() removes it.
  const dock = document.createElement("section");
  dock.className = "console-dock";
  dock.setAttribute("aria-label", tr("adv.console"));
  dock.innerHTML = `<button type="button" class="dock-bar" aria-expanded="false" aria-label="${esc(tr("adv.console_open"))}">${icon("term")}
      <span class="dock-text"><strong>${esc(tr("adv.console"))}</strong><span class="dock-last">${esc(tr("adv.console_empty"))}</span></span>${icon("up")}</button>
    <div class="dock-body"><pre class="console big" tabindex="0"></pre><div class="row end"><button type="button" class="btn ghost" data-act="clear">${esc(tr("adv.clear"))}</button></div></div>`;
  document.body.append(dock);
  document.body.classList.add("has-dock");
  const out = $(".console", dock);
  const last = $(".dock-last", dock);
  const bar = $(".dock-bar", dock);
  const setOpen = (on) => {
    dock.classList.toggle("open", on);
    bar.setAttribute("aria-expanded", String(on));
    bar.setAttribute("aria-label", tr(on ? "adv.console_close" : "adv.console_open"));
  };
  bar.onclick = () => setOpen(!dock.classList.contains("open"));
  const log = (text) => {
    out.textContent = `${text}\n\n${out.textContent}`.slice(0, 20000);
    last.textContent = text.split("\n")[0];
  };
  $('[data-act="clear"]', dock).onclick = () => { out.textContent = ""; last.textContent = tr("adv.console_empty"); };

  // Pills pick a group; a search looks through every group.
  const apply = () => {
    const q = $(".search", el).value.trim().toLowerCase();
    $$(".toggle[data-g]", el).forEach((b) => { const on = !q && b.dataset.g === active; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    $$(".cmd", el).forEach((d) => {
      d.style.display = (q ? d.textContent.toLowerCase().includes(q) : d.dataset.group === active) ? "" : "none";
    });
  };
  $$(".toggle[data-g]", el).forEach((b) => (b.onclick = () => { active = b.dataset.g; $(".search", el).value = ""; apply(); }));
  $(".search", el).oninput = apply;
  apply();
  $$(".cmd", el).forEach((d) => {
    const form = $("form", d);
    $('[data-act="editor"]', d)?.addEventListener("click", () => openEditor());
    form.onsubmit = async (e) => {
      e.preventDefault();
      const args = $$("input", form).map((i) => i.value.trim()).filter(Boolean)
        .flatMap((v, i, arr) => (i === arr.length - 1 && commandSpec(d.dataset.name).arguments.at(-1)?.variadic ? v.split(/\s+/) : [v]));
      const name = d.dataset.name;
      const secs = /watch|progress/.test(name) ? Number(args[0] || 20) + 8 : 15;
      setOpen(true);
      log(`> ${name} ${args.join(" ")}\n…`);
      const res = await runCommand(name, args, { quiet: true, timeout: secs });
      out.textContent = out.textContent.replace(/…\n/, "");
      log(res ? `> ${name} ${args.join(" ")}\n${res.text}` : `> ${tr("adv.failed", { name })}`);
    };
  });
}

/** Run a named command; asks for confirmation when the library gates it. */
async function runCommand(name, args = [], { quiet = false, timeout = 12 } = {}) {
  const spec = commandSpec(name);
  const send = (confirm) => api("command", { method: "POST", body: { name, args, confirm, timeout } });
  try {
    if (spec?.destructive) throw Object.assign(new Error(spec.danger), { status: 428 });
    const res = await send(false);
    if (!quiet) toast(res.text.split("\n")[0].slice(0, 120) || `${name}: OK`, "ok");
    return res;
  } catch (e) {
    if (e.status === 503) { openPairDialog({ reason: e.message }); return null; }
    if (e.status !== 428) { toast(e.message, "error"); return null; }
    const ok = await confirmAction({
      title: tr("cmd.confirm_title", { cmd: `${name}${args.length ? " " + args.join(" ") : ""}` }),
      danger: (spec?.danger || e.message).replace(/\nRe-run with.*$/s, ""),
      text: spec?.experimental ? trh("cmd.experimental_text", {}, { badge: expBadge() }) : "",
    });
    if (!ok) return null;
    try {
      const res = await send(true);
      toast(res.text.split("\n")[0].slice(0, 120) || `${name}: OK`, "ok");
      return res;
    } catch (err) { toast(err.message, "error"); return null; }
  }
}

// ---------------------------------------------------------------------------
// shell
// ---------------------------------------------------------------------------
/** Never fails: without history Moje kawy simply shows "Last". */
async function loadHistory() {
  try { S.history = await api("history"); } catch { /* keep what we had */ }
}

/**
 * The coffee profile `p` usually drinks around this time: finished brews of
 * the last 30 days within ±90 min of the current time of day, the most
 * frequent drink with at least 3 of them that still exists. Else null.
 */
function usualDrink(p, now = new Date()) {
  if (!S.history?.length) return null;
  const since = now.getTime() / 1000 - 30 * 86400;
  const minute = now.getHours() * 60 + now.getMinutes();
  const counts = new Map();
  S.history.forEach((e) => {
    if (e.state !== "done" || e.profile_id !== p.id || !e.drink_id || e.ts < since) return;
    const d = new Date(e.ts * 1000);
    const diff = Math.abs(d.getHours() * 60 + d.getMinutes() - minute);
    if (Math.min(diff, 1440 - diff) > 90) return;
    counts.set(e.drink_id, (counts.get(e.drink_id) || 0) + 1);
  });
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  for (const [id, n] of ranked) {
    if (n < 3) break;
    const drink = p.drinks.find((d) => d.id === id);
    if (drink) return { drink, n };
  }
  return null;
}

async function loadProfiles() {
  S.profiles = await api("profiles");
  if (S.profileId && !profile()) selectProfile(null);
  renderProfileSwitch();
}

function renderProfileSwitch() {
  const p = profile();
  $("#who").innerHTML = p
    ? `<span class="avatar sm" style="--c:${esc(p.color)}"><span>${esc(p.emoji)}</span></span><span>${esc(p.name)}</span>`
    : `<span class="avatar sm"><span>👤</span></span><span>${esc(tr("who.pick"))}</span>`;
  // On a phone the header hides "Wybierz profil": the picker tiles do that job.
  document.body.classList.toggle("no-profile", !p);
}

/** Keep the machine status the panel just read, so badges and the brew dialog use it. */
function rememberStatus(st) {
  if (!st) return;
  S.machine = {
    alerts: st.active_alerts || [],
    blocking: st.blocking_alerts || [],
    blocked_products: st.blocked_products || [],
    alert_processes: st.alert_processes || {},
    at: Date.now() / 1000,
    age: 0,
  };
  renderBadges();
}

function renderBadges() {
  const list = (S.machine.alerts || []).filter(ALERT_SEVERE);
  const bad = list.some((a) => ALERT_LEVEL(a) === "bad");
  $$("[data-badge]").forEach((b) => {
    b.textContent = list.length;
    b.classList.toggle("hidden", !list.length);
    b.classList.toggle("bad", bad);
    b.title = list.map((a) => t.alert(a)).join(", ");
  });
}

function openMore() {
  actionSheet({
    title: tr("nav.more"),
    items: MORE.map((k) => ({ icon: VIEWS[k].icon, label: VIEWS[k].title, run: () => { location.hash = `#/${k}`; } })),
  });
}

/** #/brew/<profile>/<drink>: a shortcut or NFC tag opening one drink's brew confirmation. */
function openDeepLink(pid, did) {
  history.replaceState(null, "", "#/profile");
  const p = S.profiles.find((x) => x.id === pid);
  const d = p?.drinks.find((x) => x.id === did);
  if (p) selectProfile(p.id);
  render();
  if (!d) return toast(tr("deeplink.missing"), "error");
  brewDrink(p, d);
}

function render() {
  const deep = location.hash.match(/^#\/brew\/(\w+)\/(\w+)/);
  if (deep) return openDeepLink(deep[1], deep[2]);
  const key = (location.hash.match(/^#\/(\w+)/) || [])[1] || "profile";
  const view = VIEWS[key] || VIEWS.profile;
  const current = VIEWS[key] ? key : "profile";
  const tabKey = current === "menu" ? "profile" : current;
  $$(".side nav a, .tabbar a").forEach((a) => {
    const on = a.dataset.view === (a.closest(".tabbar") ? tabKey : current);
    a.classList.toggle("on", on);
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  $('.tabbar [data-view="more"]')?.classList.toggle("on", MORE.includes(current));
  $$(".console-dock").forEach((d) => d.remove());
  document.body.classList.remove("has-dock");
  const main = $("#view");
  main.classList.remove("enter");
  void main.offsetWidth;
  main.classList.add("enter");
  view.render(main);
  if (!S.meta.paired && (key === "profile" || key === "menu" || !VIEWS[key])) {
    main.insertAdjacentHTML("afterbegin", `<div class="pair-banner"><span class="pair-banner-ico">${icon("link")}</span><p><strong>${esc(tr("banner.unpaired_title"))}</strong> ${esc(tr("banner.unpaired_text"))}</p><div class="row banner-acts"><button class="btn primary" data-act="pair-open">${esc(tr("pair.button"))}</button>${wizardOn() ? `<button class="btn ghost" data-act="setup-open">${icon("compass")}${esc(tr("setup.open"))}</button>` : ""}</div></div>`);
    bindPairButtons(main);
  }
  // While "coffee ready" shows in the tab title, keep it and only update the title it returns to.
  if (doneSignal.title != null) doneSignal.title = `${view.title} · Jura`;
  else document.title = `${view.title} · Jura`;
  renderOrderFab();
}

async function pollGateway() {
  try {
    const g = await api("gateway");
    const pill = $("#conn");
    const pairing = g.job?.kind === "pair";
    pill.className = `pill ${g.busy ? "busy" : !S.meta.paired ? "off" : g.connected ? "on" : "idle"}`;
    pill.querySelector("span").textContent = pairing ? tr("conn.pairing") : g.busy ? tr("conn.brewing", { title: g.job?.title ?? "…" })
      : tr(!S.meta.paired ? "conn.unpaired" : g.connected ? "conn.connected" : "conn.ready");
    if (g.machine?.at) { S.machine = g.machine; renderBadges(); }
    const plans = g.schedules ?? [];
    if (JSON.stringify(plans) !== JSON.stringify(S.schedules)) { S.schedules = plans; renderSchedules(); }
  } catch {
    $("#conn").className = "pill off";
    $("#conn span").textContent = tr("conn.offline");
  }
}

function renderMode() {
  const mode = $("#mode");
  const full = S.meta.mode === "simulator" ? tr(S.meta.paired ? "mode.simulator" : "mode.simulator_unpaired")
    : !S.meta.paired ? tr("mode.unpaired")
    : S.meta.device?.name ? tr("common.quoted", { text: S.meta.device.name }) : S.meta.address;
  // Phones show the machine's IP under "Jura"; the name stays on wider screens.
  const short = S.meta.mode === "simulator" || !S.meta.paired ? full : String(S.meta.address).split(":")[0];
  mode.innerHTML = `<span class="wide-only">${esc(full)}</span><span class="narrow-only">${esc(short)}</span>`;
  mode.title = S.meta.paired && S.meta.mode !== "simulator" ? `${full} · ${S.meta.address}` : full;
  mode.classList.toggle("sim", S.meta.mode === "simulator" || !S.meta.paired);
  $("#pair-side").classList.toggle("hidden", S.meta.paired || !S.meta.can_pair);
}

/** The machine's own name; the simulator's is translated. */
function deviceName() {
  return S.meta.mode === "simulator" ? tr("mode.simulator_name") : S.meta.device?.name;
}

async function reloadMeta() {
  try {
    S.meta = await api("meta");
    // A new pairing can bring a different model, with its own drinks.
    S.products = Object.fromEntries(S.meta.products.products.map((p) => [p.name, p]));
    renderMode();
    // The device probe runs in the background right after pairing.
    if (S.meta.paired && !S.meta.device?.name) setTimeout(async () => { try { S.meta = await api("meta"); renderMode(); } catch { /* ignore */ } }, 4000);
  } catch (e) { toast(e.message, "error"); }
}

// Start-up splash: visible at least SPLASH_MIN ms so the steam animation reads,
// at most until the first view is rendered (or the server turns out unreachable).
const SPLASH_MIN = 900;
const splashShown = performance.now();
function hideSplash() {
  const el = document.getElementById("splash");
  if (!el) return;
  if (document.documentElement.classList.contains("no-splash")) { el.remove(); return; }
  const wait = Math.max(0, SPLASH_MIN - (performance.now() - splashShown));
  setTimeout(() => { el.classList.add("done"); setTimeout(() => el.remove(), 600); }, wait);
}

/** Side menu, bottom tab bar and the static texts of index.html, in the panel language. */
function renderNav() {
  const badge = (k) => (k === "machine" ? `<b class="nav-badge hidden" data-badge></b>` : "");
  $(".side nav").innerHTML = Object.entries(VIEWS)
    .map(([k, v]) => `<a href="#/${k}" data-view="${k}"><span class="ico">${v.icon}</span><span>${esc(v.title)}</span>${badge(k)}</a>`)
    .join("");
  const tabbar = $(".tabbar");
  tabbar.innerHTML = TABS
    .map((k) => `<a href="#/${k}" data-view="${k}"><span class="ico" aria-hidden="true">${VIEWS[k].icon}${badge(k)}</span><span>${esc(trOpt(`tab.${k}`) ?? VIEWS[k].title)}</span></a>`)
    .join("") + `<button type="button" data-view="more" aria-haspopup="dialog"><span class="ico" aria-hidden="true">${icon("more")}</span><span>${esc(tr("nav.more"))}</span></button>`;
  tabbar.setAttribute("aria-label", tr("nav.sections"));
  $('.tabbar [data-view="more"]').onclick = openMore;
  const pairSide = $("#pair-side");
  pairSide.setAttribute("aria-label", tr("pair.button"));
  $("span", pairSide).textContent = tr("pair.button");
}

async function boot() {
  renderNav();
  try {
    S.meta = await api("meta");
  } catch (e) {
    $("#view").innerHTML = `<div class="alert bad"><span class="dot"></span>${esc(tr("boot.no_server", { detail: e.message }))}</div>`;
    hideSplash();
    return;
  }
  S.products = Object.fromEntries(S.meta.products.products.map((p) => [p.name, p]));
  renderMode();
  $("#pair-side").onclick = () => openPairDialog();
  $("#who").onclick = () => {
    const p = profile();
    const toPicker = () => { selectProfile(null); location.hash = "#/profile"; render(); };
    if (p && PHONE_UI) {
      actionSheet({ title: p.name, items: [
        { icon: icon("edit"), label: tr("profile.edit"), run: () => openProfileDialog(p) },
        { icon: icon("users"), label: tr("profile.switch_aria"), run: toPicker },
      ] });
      return;
    }
    toPicker();
  };
  await loadProfiles();
  window.addEventListener("hashchange", render);
  render();
  hideSplash();
  // Only Moje kawy uses it; redraw there unless a dialog is open on top.
  loadHistory().then(() => {
    const key = (location.hash.match(/^#\/(\w+)/) || [])[1] || "profile";
    if (key === "profile" && !$(".modal-wrap") && !$(".brew-overlay")) render();
  });
  // A brew started before a reload (or in another tab) keeps running on the
  // server; reattach so the progress view and the cancel button come back.
  let reattached = false;
  try {
    const g = await api("gateway");
    if (g.job && ["queued", "running"].includes(g.job.state)) {
      reattached = true;
      if (g.job.kind === "pair") openPairDialog({ job: g.job });
      else followJob(g.job, { product: g.job.product, params: {}, preselections: [], title: g.job.title },
        g.job.id === S.order.pending?.job ? { onEnd: orderJobEnded } : {});
    }
  } catch { reattached = true; /* server offline: pollGateway shows it */ }
  if (!reattached) await settleOrderJob();
  // No machine configured yet: the setup wizard opens by itself (until "Skip" in this session).
  // A deep link may already have opened a dialog (e.g. "pair first"): never stack the wizard on it.
  if (!reattached && !S.meta.paired && wizardOn() && !setupSkipped() && !$(".modal-wrap")) openSetupWizard({ auto: true });
  pollGateway();
  setInterval(pollGateway, 4000);
}

boot();
