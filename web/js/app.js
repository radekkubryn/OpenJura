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

function toast(msg, kind = "info") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.innerHTML = `<span>${kind === "error" ? "⚠️" : kind === "ok" ? "✅" : "☕"}</span><p>${esc(msg)}</p>`;
  $("#toasts").append(el);
  setTimeout(() => el.classList.add("out"), 4200);
  setTimeout(() => el.remove(), 4800);
}

function modal(html, { wide = false, sheet = false, onClose } = {}) {
  const wrap = document.createElement("div");
  wrap.className = `modal-wrap${sheet ? " sheet-wrap" : ""}`;
  wrap.innerHTML = `<div class="modal ${wide ? "wide" : ""}${sheet ? " sheet" : ""}" role="dialog" aria-modal="true">
    <button class="icon-btn close" aria-label="${esc(tr("common.close"))}">✕</button>${html}</div>`;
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
function confirmAction({ title, text, danger, icon = "⚠️", cta = tr("common.execute"), preview = "", extra = "" }) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal(
      `<div class="confirm">
        ${preview ? `<div class="confirm-preview">${preview}</div>` : `<div class="confirm-icon">${icon}</div>`}
        <h2>${esc(title)}</h2>
        ${text ? `<p class="muted">${text}</p>` : ""}
        ${extra}
        ${danger ? `<div class="danger-box"><strong>${esc(tr("common.attention"))}</strong><p>${esc(danger)}</p></div>` : ""}
        <label class="check"><input type="checkbox" id="ack"> <span>${esc(tr("common.ack"))}</span></label>
        <div class="row end">
          <button class="btn ghost" data-act="no">${esc(tr("common.cancel"))}</button>
          <button class="btn primary" data-act="yes" disabled>${esc(cta)}</button>
        </div>
      </div>`,
      { onClose: () => !done && resolve(false) },
    );
    const yes = $('[data-act="yes"]', m);
    $("#ack", m).onchange = (e) => (yes.disabled = !e.target.checked);
    $('[data-act="no"]', m).onclick = () => m.close();
    yes.onclick = () => { done = true; resolve(true); m.close(); };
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
    cta: `☕ ${tr("brew.cta")}`,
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

function followJob(job, drink) {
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
      toast(tr("brew.ready_toast", { name: drink.title || drinkLabel(drink.product) }), "ok");
    } else {
      $(".brew-state", ov).textContent = jobMsg(cur) || cur.state;
      toast(jobMsg(cur) || tr("brew.interrupted"), cur.state === "error" ? "error" : "info");
    }
    await loadProfiles();
    if (location.hash.startsWith("#/profile")) render();
  })();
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
      <div class="beans">${p.choices.map((c) => `<button type="button" class="bean ${Number(c.name) <= Number(value) ? "on" : ""}" data-val="${c.name}" title="${c.name}">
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
            <button type="button" class="btn ghost" data-act="brew">☕ ${esc(tr("editor.brew_nosave"))}</button>
            ${prof ? `<button type="submit" class="btn primary">💾 ${esc(tr(drink ? "editor.save_changes" : "editor.add_to_profile"))}</button>` : ""}
          </div>
        </form>
      </div>
    </div>`,
    { wide: true },
  );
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
      <div class="pair-icon" aria-hidden="true">🔗</div>
      <div class="grow"><h3>${esc(title)}</h3>
        <p class="muted small">${esc(tr("pair.cta_text"))}</p></div>
      <button class="btn primary" data-act="pair-open">🔗 ${esc(tr("pair.button"))}</button>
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
  const m = modal(`<div class="pair-host"></div>`, { onClose: () => flow?.stop() });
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
        ${inWizard ? "" : `<div class="pair-icon big" aria-hidden="true">🔗</div>
        <h2>${esc(tr(S.meta.paired ? "pair.title_again" : "pair.title"))}</h2>`}
        <p class="muted">${esc(reason || tr("pair.intro"))}</p>
        ${S.meta.paired && !inWizard ? `<div class="danger-box"><strong>${esc(tr("common.attention"))}</strong><p>${esc(tr("pair.replace_warning", { label: S.meta.label }))}</p></div>` : ""}
        <div class="row pair-scan"><button type="button" class="btn ghost" data-act="scan">🔍 ${esc(tr("pair.scan"))}</button><span class="muted small scan-note"></span></div>
        <div class="machine-list"></div>
        <form class="pair-form" autocomplete="off">
          <label class="field"><span>${esc(tr("pair.address"))}</span><input name="address" required inputmode="decimal" placeholder="${esc(tr("pair.address_ph"))}" value="${esc(address || store.get("jura.pairAddress", ""))}"></label>
          <label class="field"><span>${esc(tr("pair.pin"))}</span><input name="pin" maxlength="16" placeholder="${esc(tr("pair.pin_ph"))}"></label>
          <div class="row end"><button type="submit" class="btn primary">🔗 ${esc(tr("pair.submit"))}</button></div>
        </form>
      </div>
      <div class="pair-step hidden" data-step="wait">
        <div class="pair-wait" aria-hidden="true"><span class="pair-pulse"></span><span class="pair-icon big">☕</span></div>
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
          <span class="pair-icon" aria-hidden="true">☕</span><span class="grow"><strong>${esc(x.name || "Jura")}</strong><span class="muted small">${esc(x.address)}${x.fw ? ` · ${esc(x.fw)}` : ""}</span></span></button>`).join("");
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
    $(".pair-end-icon", root).textContent = ok ? "✅" : cur.state === "cancelled" ? "✋" : "⚠️";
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

function setupPanel() {
  if (!S.meta.setup_wizard) return "";
  const on = wizardOn();
  return `<article class="panel pair-cta setup-cta"><div class="pair-icon" aria-hidden="true">🧭</div>
    <div class="grow"><h3>${esc(tr("setup.title"))} ${expBadge()}</h3><p class="muted small">${esc(tr("setup.cta_text"))}</p></div>
    <div class="row wrap setup-cta-acts">
      <button type="button" class="toggle${on ? " on" : ""}" role="switch" aria-checked="${on}" data-act="setup-toggle">${esc(tr(on ? "setup.toggle_on" : "setup.toggle_off"))}</button>
      ${on ? `<button class="btn ghost" data-act="setup-open">🧭 ${esc(tr("setup.open"))}</button>` : ""}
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
      ${back && trail.length ? `<button type="button" class="btn ghost" data-act="back">← ${esc(tr("setup.back"))}</button>` : ""}
      ${skip ? `<button type="button" class="btn ghost" data-act="skip">${esc(tr("setup.skip"))}</button>` : ""}
      <span class="grow"></span>
      ${next ? `<button type="button" class="btn primary" data-act="next">${esc(nextLabel)} →</button>` : ""}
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
      body.innerHTML = `<div class="setup-hero" aria-hidden="true">☕</div>
        <h2>${esc(tr("setup.welcome_title"))}</h2>
        <p class="muted">${esc(tr("setup.welcome_text"))}</p>
        <div class="setup-lang"><span class="muted small">🌐 ${esc(tr("settings.lang_title"))}</span>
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
        <div class="setup-choices" role="radiogroup">${opt("wifi", "📶")}${opt("new", "📦")}</div>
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
      body.innerHTML = `<div class="setup-hero" aria-hidden="true">📡</div>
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
        const inner = `<span class="pair-icon" aria-hidden="true">${d.likely ? "☕" : "📶"}</span><span class="grow"><strong>${esc(d.name || tr("setup.bt_unnamed"))}</strong>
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
          html = `<div class="setup-status ok">✅ ${esc(tr("setup.bt_ok"))}${bt.transport === "simulated" ? ` <span class="badge exp">${esc(tr("setup.sim_badge"))}</span>` : ""}</div>`;
        } else {
          const kind = b?.kind || "error";
          const hint = trOpt(`setup.hint.${kind}.${bt.os}`) ?? trOpt(`setup.hint.${kind}`) ?? tr("setup.hint.error");
          html = `<div class="setup-status bad"><strong>⚠️ ${esc(trServer(`ble_${kind}`, { detail: b?.detail || "" }, b?.detail || kind))}</strong>
            <p>${esc(hint)}</p>${b?.detail && kind !== "missing" && kind !== "error" ? `<p class="muted small setup-detail">${esc(b.detail)}</p>` : ""}
            <button type="button" class="btn ghost" data-act="recheck">↻ ${esc(tr("setup.bt_recheck"))}</button></div>`;
        }
        $(".setup-bt", body).innerHTML = html;

        let scan = "";
        if (bt?.state !== "checking" && b?.available) {
          scan = `<p class="muted small setup-mode-hint">${esc(tr("setup.bt_mode_hint"))}</p>
            <div class="row pair-scan"><button type="button" class="btn ${devices ? "ghost" : "primary"}" data-act="scan" ${scanning ? "disabled" : ""}>🔍 ${esc(tr(scanning ? "setup.bt_scanning" : devices ? "setup.bt_rescan" : "setup.bt_scan"))}</button></div>`;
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
          next.textContent = `${tr(canSend() ? "setup.next" : "setup.bt_to_joe")} →`;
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
      body.innerHTML = `<div class="setup-hero" aria-hidden="true">📶</div>
        <h2>${esc(tr("setup.wifi_title"))}</h2>
        <p class="muted">${esc(tr("setup.wifi_text", { name: dev?.name || device || "" }))}</p>
        <form class="setup-wifi" autocomplete="off">
          <label class="field"><span>${esc(tr("setup.wifi_ssid"))}</span><input name="ssid" required maxlength="32" spellcheck="false" autocapitalize="off" placeholder="${esc(tr("setup.wifi_ssid_ph"))}" value="${esc(ssid ?? w?.ssid ?? "")}"></label>
          ${fromHint ? `<p class="muted small setup-note">${esc(tr("setup.wifi_hint_from"))}</p>` : ""}
          <label class="field"><span>${esc(tr("setup.wifi_password"))}</span>
            <span class="pw-row"><input name="password" type="password" maxlength="63" autocomplete="new-password" spellcheck="false" autocapitalize="off" placeholder="${esc(tr("setup.wifi_password_ph"))}">
            <button type="button" class="icon-btn" data-act="eye" aria-pressed="false" aria-label="${esc(tr("setup.wifi_show"))}">👁</button></span></label>
          ${w?.band === "5" ? `<div class="warn-box"><strong>${esc(tr("setup.wifi_5ghz_title"))}</strong><p>${esc(tr("setup.wifi_5ghz"))}</p></div>` : ""}
          <p class="muted small setup-note">${esc(tr("setup.wifi_rules"))}</p>
          <div class="danger-box"><strong>${esc(tr("common.attention"))}</strong><p>${esc(tr("setup.wifi_danger"))}</p></div>
          <p class="muted small setup-note">🔒 ${esc(tr("setup.wifi_privacy"))}</p>
          <label class="check"><input type="checkbox" name="ack"> <span>${esc(tr("setup.wifi_ack"))}</span></label>
          <div class="row setup-nav">
            <button type="button" class="btn ghost" data-act="back">← ${esc(tr("setup.back"))}</button>
            <span class="grow"></span>
            <button type="submit" class="btn primary" disabled>📡 ${esc(tr("setup.wifi_send"))}</button></div>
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
      body.innerHTML = `<div class="pair-wait" aria-hidden="true"><span class="pair-pulse"></span><span class="pair-icon big join-icon">📡</span></div>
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
          $(".join-icon", body).textContent = cur.state === "cancelled" ? "✋" : "⚠️";
          $(".join-title", body).textContent = tr(cur.state === "cancelled" ? "setup.join_cancelled" : "setup.join_fail_title");
          $(".join-acts", body).innerHTML = `<button type="button" class="btn ghost" data-act="back">← ${esc(tr("setup.join_back_wifi"))}</button>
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
      body.innerHTML = `<div class="setup-hero" aria-hidden="true">📱</div>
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
        body.innerHTML = `<div class="setup-hero" aria-hidden="true">👥</div>
          <h2>${esc(tr("setup.profile_title"))}</h2>
          <p class="muted">${esc(tr("setup.profiles_have", { n: S.profiles.length }))}</p>
          <div class="setup-avatars">${S.profiles.slice(0, 8).map((p) => `<span class="avatar" style="--c:${esc(p.color)}" title="${esc(p.name)}"><span>${esc(p.emoji)}</span></span>`).join("")}</div>
          ${nav({ next: true })}`;
        return bindNav(() => go("done"));
      }
      let emoji = EMOJIS[0];
      body.innerHTML = `<div class="setup-hero" aria-hidden="true">👋</div>
        <h2>${esc(tr("setup.profile_title"))}</h2>
        <p class="muted">${esc(tr("setup.profile_text"))}</p>
        <form class="setup-profile" autocomplete="off">
          <label class="field"><span>${esc(tr("profile.name"))}</span><input name="name" required maxlength="32" placeholder="${esc(tr("profile.name_ph"))}"></label>
          <div class="emoji-grid">${EMOJIS.slice(0, 9).map((e) => `<button type="button" data-e="${e}" class="${e === emoji ? "on" : ""}">${e}</button>`).join("")}</div>
          <div class="row setup-nav">
            ${trail.length ? `<button type="button" class="btn ghost" data-act="back">← ${esc(tr("setup.back"))}</button>` : ""}
            <button type="button" class="btn ghost" data-act="later">${esc(tr("setup.profile_later"))}</button>
            <span class="grow"></span>
            <button type="submit" class="btn primary">${esc(tr("profile.create"))} →</button></div>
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
      body.innerHTML = `<div class="setup-hero ok" aria-hidden="true">✅</div>
        <h2>${esc(tr("setup.done_title"))}</h2>
        <p class="muted">${esc(tr(sim ? "setup.done_sim" : S.meta.paired ? "setup.done_text" : "setup.done_unpaired"))}</p>
        <div class="row center"><button type="button" class="btn primary" data-act="finish">☕ ${esc(tr("setup.done_cta"))}</button></div>`;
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
  $('[data-act="del"]', m)?.addEventListener("click", async () => {
    if (!confirm(tr("profile.delete_confirm", { name: existing.name }))) return;
    await api(`profiles/${existing.id}`, { method: "DELETE" });
    if (S.profileId === existing.id) selectProfile(null);
    m.close(); await loadProfiles(); render();
  });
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
  profile: { icon: "☕", render: viewProfile },
  menu: { icon: "📋", render: viewMenu },
  machine: { icon: "📊", render: viewMachine },
  stats: { icon: "📈", render: viewStats },
  care: { icon: "🧽", render: viewCare },
  settings: { icon: "⚙️", render: viewSettings },
  advanced: { icon: "🧪", render: viewAdvanced },
};
// Titles follow the panel language, so they are read at render time.
Object.entries(VIEWS).forEach(([k, v]) => Object.defineProperty(v, "title", { get: () => tr(`view.${k}`) }));
// Phones and tablets: these sit in the bottom bar, the rest behind "Więcej".
const TABS = ["profile", "menu", "machine", "stats"];
const MORE = ["care", "settings", "advanced"];

const coffees = (n) => tr("count.coffees", { n });

const brewDrink = (p, d) =>
  brew({ product: d.product, params: d.params, preselections: d.preselections, title: d.title, profile_id: p.id, drink_id: d.id });

const drinkPayload = (d, title = d.title) => ({
  title, note: d.note || "", product: d.product, params: d.params, preselections: d.preselections,
});

function viewProfile(el) {
  if (!S.profiles.length || !profile()) {
    el.innerHTML = `<section class="hero">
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
        <button class="profile-card add" data-act="new"><div class="avatar"><span>＋</span></div><strong>${esc(tr("profile.new"))}</strong></button>
      </div>`;
    $$(".profile-card[data-id]", el).forEach((b) => (b.onclick = () => { selectProfile(b.dataset.id); render(); }));
    $('[data-act="new"]', el).onclick = () => openProfileDialog();
    return;
  }
  const p = profile();
  const last = p.drinks.filter((d) => d.last_brewed).sort((a, b) => b.last_brewed - a.last_brewed)[0];
  el.innerHTML = `<section class="profile-head" style="--c:${esc(p.color)}">
      <div class="avatar big"><span>${esc(p.emoji)}</span></div>
      <div class="ph-text"><h1>${esc(tr("profile.hello", { name: p.name }))}</h1>
      <p class="muted">${esc(p.drinks.length ? tr("profile.summary", { coffees: coffees(p.drinks.length), n: p.brews ?? 0 }) : tr("profile.empty"))}</p></div>
      <div class="row end ph-actions">
        <button class="btn ghost" data-act="edit" aria-label="${esc(tr("profile.edit"))}">✏️<span> ${esc(tr("profile.edit_btn"))}</span></button>
        <button class="btn ghost" data-act="switch" aria-label="${esc(tr("profile.switch_aria"))}">👥<span> ${esc(tr("profile.switch_btn"))}</span></button>
        <button class="btn primary ph-add" data-act="add">＋ ${esc(tr("editor.new_title"))}</button>
      </div>
    </section>
    ${last ? `<div class="again">
      <div class="again-art">${drinkSVG(last.product, S.products[last.product], last.params, { preselections: last.preselections, animate: false })}</div>
      <p><span class="muted small">${esc(tr("profile.last", { when: whenLabel(last.last_brewed) }))}</span><strong>${esc(last.title)}</strong></p>
      <button class="btn primary" data-act="again">☕ ${esc(tr("profile.again"))}</button></div>` : ""}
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
              <button class="btn primary brew-btn" data-act="brew">☕ ${esc(tr("drink.brew"))}</button>
              <button class="icon-btn" data-act="more" aria-label="${esc(tr("drink.more_aria", { title: d.title }))}" title="${esc(tr("drink.more"))}">⋯</button>
            </div>
          </div></article>`).join("")}
      <button class="drink-card add" data-act="add"><span class="plus">＋</span><strong>${esc(tr("profile.add_card"))}</strong><span class="muted small wide-only">${esc(tr("profile.add_card_sub"))}</span></button>
    </div>`;
  $$('[data-act="add"]', el).forEach((b) => (b.onclick = () => openEditor()));
  $('.profile-head [data-act="edit"]', el).onclick = () => openProfileDialog(p);
  $('[data-act="switch"]', el).onclick = () => { selectProfile(null); render(); };
  $('[data-act="again"]', el)?.addEventListener("click", () => brewDrink(p, last));
  $$(".drink-card[data-id]", el).forEach((card) => {
    const d = p.drinks.find((x) => x.id === card.dataset.id);
    $('[data-act="brew"]', card).onclick = () => brewDrink(p, d);
    $('[data-act="more"]', card).onclick = () => drinkMenu(p, d);
  });
  enableDrinkDrag(el, p);
}

/** Edit, duplicate, copy, move, shortcut link and delete for one saved drink. */
function drinkMenu(p, d) {
  const idx = p.drinks.findIndex((x) => x.id === d.id);
  const others = S.profiles.filter((x) => x.id !== p.id);
  actionSheet({
    title: d.title,
    sub: esc(drinkLabel(d.product)),
    items: [
      { icon: "✏️", label: tr("dm.edit"), run: () => openEditor({ drink: d }) },
      { icon: "⧉", label: tr("dm.duplicate"), run: () => duplicateDrink(p, d) },
      others.length && { icon: "👥", label: tr("dm.copy_to"), run: () => copyDrinkTo(p, d, others) },
      idx > 0 && { icon: "↑", label: tr("dm.earlier"), run: () => moveDrink(p, idx, idx - 1) },
      idx < p.drinks.length - 1 && { icon: "↓", label: tr("dm.later"), run: () => moveDrink(p, idx, idx + 1) },
      { icon: "🔗", label: tr("dm.shortcut"), run: () => openShortcut(p, d) },
      { icon: "🗑", label: tr("dm.delete"), danger: true, run: () => deleteDrink(p, d) },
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

async function deleteDrink(p, d) {
  if (!confirm(tr("dm.delete_confirm", { title: d.title }))) return;
  try {
    await api(`profiles/${p.id}/drinks/${d.id}`, { method: "DELETE" });
    await loadProfiles(); render();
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
      <div class="confirm-icon" aria-hidden="true">🔗</div>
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
  el.innerHTML = `<section class="section-head row"><div><h1>${esc(tr("view.stats"))}</h1>
      <p class="muted">${esc(tr("stats.intro"))}</p></div>
      <div class="seg range" role="group" aria-label="${esc(tr("stats.range"))}">${[["7", tr("stats.days", { n: 7 })], ["30", tr("stats.days", { n: 30 })], ["all", tr("stats.all")]]
        .map(([k, l]) => `<button type="button" data-range="${k}" class="${k === range ? "on" : ""}" aria-pressed="${k === range}">${esc(l)}</button>`).join("")}</div></section>
    <div class="stats"><div class="skeleton tall"></div></div>`;
  $$("[data-range]", el).forEach((b) => (b.onclick = () => { store.set("jura.statsRange", b.dataset.range); viewStats(el); }));
  api("history")
    .then((entries) => { if (location.hash.startsWith("#/stats")) drawStats($(".stats", el), entries, range); })
    .catch((e) => { $(".stats", el).innerHTML = `<div class="alert bad"><span class="dot"></span>${esc(e.message)}</div>`; });
}

function drawStats(box, entries, range) {
  const now = Date.now() / 1000;
  const done = entries.filter((e) => e.state === "done");
  if (!done.length) {
    box.innerHTML = `<article class="panel empty"><div class="confirm-icon" aria-hidden="true">📈</div>
      <h3>${esc(tr("stats.empty_title"))}</h3><p class="muted">${esc(tr("stats.empty_text"))}</p>
      <a class="btn primary" href="#/profile">☕ ${esc(tr("stats.to_coffees"))}</a></article>`;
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
  const STATE_ICON = { done: "✅", cancelled: "⏹", error: "⚠️" };
  const recent = entries.slice(-12).reverse();

  const none = `<p class="muted small">${esc(tr("stats.none"))}</p>`;
  box.innerHTML = `<div class="kpis">${kpis.map(([n, l], i) => `<div class="kpi" style="--i:${i}"><strong>${n}</strong><span>${esc(l)}</span></div>`).join("")}</div>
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

function viewMenu(el) {
  el.innerHTML = `<section class="section-head"><h1>${esc(tr("menu.title"))}</h1>
    <p class="muted">${esc(tr("menu.intro", { model: S.meta.machine_type }))}</p></section>
    <div class="menu-grid">${Object.keys(S.products).map((n, i) => {
      const prod = S.products[n];
      return `<article class="menu-card" style="--i:${i}" data-p="${n}">
        <div class="drink-art">${drinkSVG(n, prod, {})}</div>
        <span class="kicker">${esc(drinkTag(n))}</span>
        <h3>${esc(drinkLabel(n))}</h3>
        <div class="row center">
          <button class="btn primary" data-act="brew">☕ ${esc(tr("drink.brew"))}</button>
          <button class="btn ghost" data-act="custom">🎛 ${esc(tr("menu.custom"))}</button>
        </div></article>`;
    }).join("")}</div>`;
  $$(".menu-card", el).forEach((c) => {
    $('[data-act="brew"]', c).onclick = () => brew({ product: c.dataset.p, profile_id: S.profileId || undefined });
    $('[data-act="custom"]', c).onclick = () => openEditor({ productName: c.dataset.p });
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
  el.innerHTML = `<section class="section-head row"><div><h1>${esc(tr("machine.title"))}</h1>
      <p class="muted">${esc(name ? `${tr("common.quoted", { text: name })} · ` : "")}${esc(S.meta.address)} · ${esc(S.meta.machine_type)}${d.fw ? ` · ${esc(d.fw)}` : ""}</p></div>
      <div class="row end grow"><button class="btn ghost" data-act="refresh">↻ ${esc(tr("machine.refresh"))}</button></div></section>
    <div class="dash">
      <article class="panel span3">${h3("machine.alerts")}<div class="alerts"><div class="skeleton"></div></div></article>
      <article class="panel span2">${h3("machine.wear")}<div class="gauges"><div class="skeleton"></div></div></article>
      <article class="panel">${h3("machine.quick")}<div class="quick">
        <p class="muted small quick-label">${esc(tr("machine.panel"))}</p>
        <div class="quick-pair" role="group" aria-label="${esc(tr("machine.panel"))}">
          <button class="btn ghost" data-cmd="lock">🔒 ${esc(tr("machine.lock"))}</button>
          <button class="btn ghost" data-cmd="unlock">🔓 ${esc(tr("machine.unlock"))}</button>
        </div>
        <button class="btn ghost" data-cmd="cancel">⏹ ${esc(tr("machine.cancel_step"))}</button>
        <button class="btn ghost" data-cmd="restart">🔄 ${esc(tr("machine.restart"))}</button>
        <button class="btn ghost" data-cmd="power-off">⏻ ${esc(tr("machine.standby"))}</button>
      </div></article>
      <article class="panel span2">${h3("machine.drink_stats")}<div class="bars"><div class="skeleton"></div></div></article>
      <article class="panel">${h3("machine.counters")}<div class="counters"><div class="skeleton"></div></div></article>
      <article class="panel span3">${h3("machine.device")}<dl class="kv">
        ${[["dev.name", name], ["dev.fw", d.fw], ["dev.hw", d.hw], ["dev.article", d.article], ["dev.number", d.machine_number], ["dev.production", d.production], ["dev.profile", S.meta.machine_type], ["dev.mode", tr(S.meta.mode === "simulator" ? "dev.mode_sim" : "dev.mode_real")]]
          .filter(([, v]) => v != null && v !== "").map(([k, v]) => `<dt>${esc(tr(k))}</dt><dd>${esc(v)}</dd>`).join("")}
      </dl></article>
    </div>`;
  $('[data-act="refresh"]', el).onclick = () => viewMachine(el);
  $$("[data-cmd]", el).forEach((b) => (b.onclick = () => runCommand(b.dataset.cmd, [])));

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
    <div class="care-grid">${S.meta.processes.map((p, i) => {
      const [name, desc, icon] = t.process(p);
      const alerting = S.info?.status?.alert_processes && Object.values(S.info.status.alert_processes).includes(p);
      return `<article class="care-card ${alerting ? "alerting" : ""}" style="--i:${i}" data-p="${p}">
        <div class="care-icon">${icon}</div><h3>${esc(name)}</h3><p class="muted small">${esc(desc)}</p>
        ${alerting ? `<span class="badge warn">${esc(tr("care.asks"))}</span>` : ""}
        <button class="btn primary" data-act="start">${esc(tr("common.run"))}</button></article>`;
    }).join("")}</div>
    <article class="panel pair-cta"><div class="pair-icon" aria-hidden="true">👀</div>
      <div class="grow"><h3>${esc(tr("care.running_title"))} ${expBadge()}</h3>
      <p class="muted small">${esc(tr("care.running_text"))}</p></div>
      <button class="btn ghost" data-act="watch">👀 ${esc(tr("care.watch"))}</button></article>`;
  $$(".care-card", el).forEach((c) => {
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
  const [name, , icon] = proc ? t.process(proc) : [tr("wizard.running"), "", "⚙️"];
  let open = true;
  let last = null;
  let steps = 0;
  const m = modal(`<div class="wizard">
      <div class="care-icon wiz-icon" aria-hidden="true">${icon}</div>
      <h2>${esc(name)} ${expBadge()}</h2>
      <p class="wiz-step" aria-live="polite">${esc(tr("wizard.waiting"))}</p>
      <div class="wiz-bar"><i></i></div>
      <p class="muted small wiz-hint">${esc(tr("wizard.hint"))}</p>
      <div class="brew-log wiz-log"></div>
      <div class="row center wrap wiz-actions">
        <button class="btn primary hidden" data-act="accept">✅ ${esc(tr("wizard.accept"))}</button>
        <button class="btn ghost" data-act="next">⏭ ${esc(tr("wizard.next"))}</button>
        <button class="btn danger ghost" data-act="cancel">⏹ ${esc(tr("common.stop"))}</button>
      </div>
      <button class="btn tiny ghost wiz-skip" data-act="skip">⏩ ${esc(tr("wizard.skip_quality"))}</button>
    </div>`, { onClose: () => { open = false; } });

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
      icon: "⏭", cta: tr("wizard.skip_cta"),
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
        again.textContent = `↻ ${tr("wizard.check_again")}`;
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
      if (v.completed || last?.terminal) return finish(`${last ? t.step(last) : tr("wizard.finished")} ✅`, true);
    }
  };
  watch();
}

function backupPanel() {
  return `<article class="panel backup"><h3>${esc(tr("backup.title"))}</h3>
    <p class="muted small">${esc(tr("backup.text"))}</p>
    <div class="row wrap"><a class="btn ghost" href="/api/profiles/export" download>⬇️ ${esc(tr("backup.download"))}</a>
      <label class="btn ghost file-btn">⬆️ ${esc(tr("backup.upload"))}<input type="file" accept="application/json,.json" hidden></label></div></article>`;
}

function bindBackup(el) {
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
        { icon: "➕", label: tr("backup.merge"), run: () => run("merge") },
        {
          icon: "♻️", label: tr("backup.replace"), danger: true,
          run: async () => {
            const ok = await confirmAction({
              title: tr("backup.replace_title"),
              danger: tr("backup.replace_danger", { n: S.profiles.length }),
              icon: "♻️", cta: tr("backup.replace_cta"),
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
  return `<article class="panel lang-panel"><div class="pair-icon" aria-hidden="true">🌐</div>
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
    $(".section-head", el).insertAdjacentHTML("afterend", langPanel() + setupPanel());
    el.insertAdjacentHTML("beforeend", backupPanel());
    bindPairButtons(el);
    bindLang(el);
    return bindBackup(el);
  }
  const wifi = [["set-name", "wifi.name"], ["set-pin", "wifi.pin"], ["set-ssid", "wifi.ssid"], ["set-password", "wifi.password"]];
  el.innerHTML = `<section class="section-head"><h1>${esc(tr("settings.title"))}</h1>
    <p class="muted">${esc(tr("settings.intro"))}</p></section>
    ${langPanel()}
    <div class="settings-grid"><div class="skeleton tall"></div></div>
    <article class="panel wifi"><h3>${esc(tr("settings.wifi"))}</h3>
      <p class="muted small">${esc(tr("settings.wifi_text"))}</p>
      <div class="wifi-grid">
        ${wifi.map(([c, k]) => `<form class="inline-form" data-cmd="${c}"><label class="field"><span>${esc(tr(k))}</span>
            <input ${c === "set-password" ? 'type="password"' : ""} required maxlength="64" placeholder="${esc(tr(`${k}_ph`))}"></label>
            <button class="btn ghost">${esc(tr("common.save"))}</button></form>`).join("")}
      </div></article>
    ${S.meta.can_pair ? `<article class="panel pair-cta">
      <div class="pair-icon" aria-hidden="true">🔗</div>
      <div class="grow"><h3>${esc(tr("settings.pairing"))}</h3><p class="muted small">${esc(tr("settings.paired_as", { label: S.meta.label, address: S.meta.address }))}</p></div>
      <button class="btn ghost" data-act="pair-open">🔗 ${esc(tr("pair.title_again"))}</button></article>` : ""}
    ${setupPanel()}
    ${backupPanel()}`;
  bindPairButtons(el);
  bindBackup(el);
  bindLang(el);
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
  $(".settings-grid", el).innerHTML = S.meta.settings.map((s, i) => {
    const r = byName[s.name] || {};
    let current = r.item;
    if (s.kind === "step_slider" && r.raw) current = parseInt(r.raw, 16);
    const input = s.kind === "step_slider"
      ? `<input type="range" min="${s.minimum}" max="${s.maximum}" step="${s.step || 1}" value="${current ?? s.minimum}"><output>${current ?? "?"}</output>`
      : `<select>${current == null ? `<option value="">${esc(tr("settings.unknown", { raw: r.raw || tr("settings.none") }))}</option>` : ""}${s.items.map((it) => `<option value="${esc(it.name)}" ${it.name === current ? "selected" : ""}>${esc(t.item(it.name))}</option>`).join("")}</select>`;
    return `<article class="setting" style="--i:${i}" data-name="${s.name}"><h3>${esc(t.setting(s.name))}</h3>
      <p class="muted small">${esc(tr("settings.now"))} <b>${esc(current != null ? (s.kind === "step_slider" ? current : t.item(current)) : r.raw ? `0x${r.raw}` : "?")}</b></p>
      <div class="setting-input">${input}</div><button class="btn ghost" disabled>${esc(tr("common.save"))}</button></article>`;
  }).join("");
  $$(".setting", el).forEach((card) => {
    const ctl = $("select, input", card);
    const btn = $("button", card);
    const out = $("output", card);
    ctl.oninput = () => { btn.disabled = false; if (out) out.textContent = ctl.value; };
    btn.onclick = async () => {
      const res = await runCommand("setting", [card.dataset.name, ctl.value]);
      if (res) { toast(tr("settings.saved"), "ok"); viewSettings(el); }
    };
  });
}

function viewAdvanced(el) {
  if (!S.meta.paired) return unpairedView(el, tr("adv.title"), tr("adv.unpaired"));
  const cmds = S.meta.commands;
  const group = (c) => (c.unsupported ? "unsupported" : c.destructive ? "destructive" : "read");
  el.innerHTML = `<section class="section-head row"><div><h1>${esc(tr("adv.title"))}</h1>
      <p class="muted">${trh("adv.intro", { n: cmds.length }, { badge: expBadge() })}</p></div>
      <input class="search grow" placeholder="${esc(tr("adv.search"))}" type="search"></section>
    <div class="adv">
      <div class="cmd-list">${["read", "destructive", "unsupported"].map((g) => {
        const items = cmds.filter((c) => group(c) === g);
        if (!items.length) return "";
        return `<h4>${esc(tr(`adv.group.${g}`))}</h4>` +
          items.map((c) => `<details class="cmd" data-name="${c.name}"><summary>
            <code>${esc(c.name)}</code>${c.experimental ? `<span class="badge exp">${esc(tr("common.experimental_short"))}</span>` : ""}${c.dynamic ? `<span class="badge">${esc(tr("adv.write"))}</span>` : ""}
            <span class="muted small">${esc(c.description)}</span></summary>
            <form class="cmd-form">${c.arguments.map((a) => `<label class="field small"><span>${esc(a.name)}${a.optional ? ` ${esc(tr("common.optional"))}` : ""}</span>
              <input name="${esc(a.name)}" ${a.optional ? "" : "required"} placeholder="${esc(a.help)}"></label>`).join("")}
              ${c.unsupported ? `<p class="muted small">${esc(trOpt(`cmd.unsupported.${c.name}`) ?? c.unsupported)}</p>` : c.job_only ? `<button type="button" class="btn primary" data-act="editor">${esc(tr("adv.open_editor"))}</button>` : `<button class="btn ${c.destructive ? "danger" : "primary"}">${esc(tr("common.run"))}</button>`}
            </form></details>`).join("");
      }).join("")}</div>
      <div class="console-wrap"><div class="row"><h3 class="grow">${esc(tr("adv.console"))}</h3><button class="btn tiny ghost" data-act="clear">${esc(tr("adv.clear"))}</button></div><pre class="console big"></pre></div>
    </div>`;
  const out = $(".console", el);
  const log = (s) => { out.textContent = `${s}\n\n${out.textContent}`.slice(0, 20000); };
  $('[data-act="clear"]', el).onclick = () => (out.textContent = "");
  $(".search", el).oninput = (e) => {
    const q = e.target.value.toLowerCase();
    $$(".cmd", el).forEach((d) => (d.style.display = d.textContent.toLowerCase().includes(q) ? "" : "none"));
  };
  $$(".cmd", el).forEach((d) => {
    const form = $("form", d);
    $('[data-act="editor"]', d)?.addEventListener("click", () => openEditor());
    form.onsubmit = async (e) => {
      e.preventDefault();
      const args = $$("input", form).map((i) => i.value.trim()).filter(Boolean)
        .flatMap((v, i, arr) => (i === arr.length - 1 && commandSpec(d.dataset.name).arguments.at(-1)?.variadic ? v.split(/\s+/) : [v]));
      const name = d.dataset.name;
      const secs = /watch|progress/.test(name) ? Number(args[0] || 20) + 8 : 15;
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
  $$(".side nav a, .tabbar a").forEach((a) => {
    a.classList.toggle("on", a.dataset.view === current);
    if (a.dataset.view === current) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  $('.tabbar [data-view="more"]')?.classList.toggle("on", MORE.includes(current));
  const main = $("#view");
  main.classList.remove("enter");
  void main.offsetWidth;
  main.classList.add("enter");
  view.render(main);
  if (!S.meta.paired && (key === "profile" || key === "menu" || !VIEWS[key])) {
    main.insertAdjacentHTML("afterbegin", `<div class="pair-banner"><span>🔗</span><p><strong>${esc(tr("banner.unpaired_title"))}</strong> ${esc(tr("banner.unpaired_text"))}</p><div class="row banner-acts"><button class="btn primary" data-act="pair-open">${esc(tr("pair.button"))}</button>${wizardOn() ? `<button class="btn ghost" data-act="setup-open">🧭 ${esc(tr("setup.open"))}</button>` : ""}</div></div>`);
    bindPairButtons(main);
  }
  document.title = `${view.title} · Jura`;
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
  } catch {
    $("#conn").className = "pill off";
    $("#conn span").textContent = tr("conn.offline");
  }
}

function renderMode() {
  const mode = $("#mode");
  const full = S.meta.mode === "simulator" ? tr("mode.simulator")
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
    .join("") + `<button type="button" data-view="more" aria-haspopup="dialog"><span class="ico" aria-hidden="true">⋯</span><span>${esc(tr("nav.more"))}</span></button>`;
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
  $("#who").onclick = () => { selectProfile(null); location.hash = "#/profile"; render(); };
  await loadProfiles();
  window.addEventListener("hashchange", render);
  render();
  hideSplash();
  // A brew started before a reload (or in another tab) keeps running on the
  // server; reattach so the progress view and the cancel button come back.
  let reattached = false;
  try {
    const g = await api("gateway");
    if (g.job && ["queued", "running"].includes(g.job.state)) {
      reattached = true;
      if (g.job.kind === "pair") openPairDialog({ job: g.job });
      else followJob(g.job, { product: g.job.product, params: {}, preselections: [], title: g.job.title });
    }
  } catch { reattached = true; /* server offline: pollGateway shows it */ }
  // No machine configured yet: the setup wizard opens by itself (until "Skip" in this session).
  // A deep link may already have opened a dialog (e.g. "pair first"): never stack the wizard on it.
  if (!reattached && !S.meta.paired && wizardOn() && !setupSkipped() && !$(".modal-wrap")) openSetupWizard({ auto: true });
  pollGateway();
  setInterval(pollGateway, 4000);
}

boot();
