import { DRINKS, drinkLabel, drinkSVG, setDrinkProgress } from "./drinks.js";
import { t, ALERT_LEVEL } from "./i18n.js";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
    throw new Error(e.name === "TimeoutError" ? `Brak odpowiedzi serwera po ${ms / 1000}s` : `Serwer niedostępny: ${e.message}`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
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
    <button class="icon-btn close" aria-label="Zamknij">✕</button>${html}</div>`;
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
function confirmAction({ title, text, danger, icon = "⚠️", cta = "Wykonaj", preview = "", extra = "" }) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal(
      `<div class="confirm">
        ${preview ? `<div class="confirm-preview">${preview}</div>` : `<div class="confirm-icon">${icon}</div>`}
        <h2>${esc(title)}</h2>
        ${text ? `<p class="muted">${text}</p>` : ""}
        ${extra}
        ${danger ? `<div class="danger-box"><strong>Uwaga</strong><p>${esc(danger)}</p></div>` : ""}
        <label class="check"><input type="checkbox" id="ack"> <span>Rozumiem i potwierdzam</span></label>
        <div class="row end">
          <button class="btn ghost" data-act="no">Anuluj</button>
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

/** "dziś 8:12", "wczoraj 19:03", "3 dni temu", "12 lis". */
function whenLabel(ts) {
  const d = new Date(ts * 1000);
  const now = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  const hm = d.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
  if (diff <= 0) return `dziś ${hm}`;
  if (diff === 1) return `wczoraj ${hm}`;
  if (diff < 7) return `${diff} dni temu`;
  return d.toLocaleDateString("pl-PL", { day: "numeric", month: "short" });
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
  return `<div class="warn-box"><strong>${blocked ? "Ekspres może odrzucić ten napój" : "Ekspres zgłasza"}</strong>
    <ul>${list.map((a) => `<li class="${ALERT_LEVEL(a)}">${esc(t.alert(a))}</li>`).join("")}</ul>
    <p>${age == null || age < 1 ? "Stan sprzed chwili." : `Stan sprzed ${age} min.`} Sprawdź ekspres, zanim zaparzysz.</p></div>`;
}

async function brew({ product, params = {}, preselections = [], title, profile_id, drink_id }) {
  if (S.activeJob) return toast("Ekspres już coś przygotowuje", "error");
  if (!S.meta.paired) return openPairDialog({ reason: "Żeby zaparzyć kawę, najpierw sparuj ten komputer z ekspresem." });
  const prod = S.products[product];
  const ok = await confirmAction({
    title: `Zaparzyć ${title || drinkLabel(product)}?`,
    text: `<div class="chips center">${paramSummary(product, params, preselections)}</div>
           <p class="muted small">Podstaw filiżankę pod wylewkę. Polecenie trafi do ekspresu ${esc(S.meta.mode === "simulator" ? "(SYMULATOR)" : S.meta.address)}.</p>`,
    preview: drinkSVG(product, prod, params, { preselections }),
    extra: brewWarnings(product),
    cta: "☕ Parz teraz",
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
      <p class="brew-state">Łączę z ekspresem…</p>
      <p class="brew-pct">0%</p>
      <div class="brew-log"></div>
      <div class="row center">
        <button class="btn danger" data-act="cancel">⏹ Przerwij</button>
        <button class="btn ghost hidden" data-act="close">Zamknij</button>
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
      $(".brew-state", ov).textContent = "Przerywam…";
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
        $(".brew-state", ov).textContent = cur.message;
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
      $(".brew-state", ov).textContent = cur.message;
      ov.classList.add("celebrate");
      toast(`${drink.title || drinkLabel(drink.product)} gotowe!`, "ok");
    } else {
      $(".brew-state", ov).textContent = cur.message || cur.state;
      toast(cur.message || "Parzenie przerwane", cur.state === "error" ? "error" : "info");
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
    p.live_verified ? "" : `<span class="badge exp" title="Parametr nie był weryfikowany na sprzęcie — może źle zaparzyć">eksperymentalny</span>`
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
      <header><h2>${drink ? "Edytuj kawę" : "Nowa kawa"}${prof ? ` <span class="muted">dla ${esc(prof.emoji)} ${esc(prof.name)}</span>` : ""}</h2></header>
      <div class="carousel">${names
        .map((n) => `<button type="button" class="tile ${n === state.product ? "on" : ""}" data-product="${n}">
          ${drinkSVG(n, S.products[n], {}, { animate: false })}<span>${esc(drinkLabel(n))}</span></button>`)
        .join("")}</div>
      <div class="editor-body">
        <div class="preview"><div class="preview-svg"></div><div class="preview-name"></div><div class="chips center preview-chips"></div></div>
        <form class="controls" autocomplete="off">
          <label class="field"><span>Nazwa</span><input name="title" maxlength="40" placeholder="np. Poranne latte"></label>
          <div class="params"></div>
          <div class="presel"></div>
          <label class="field"><span>Notatka</span><input name="note" maxlength="140" placeholder="np. z mlekiem owsianym"></label>
          <div class="row end">
            <button type="button" class="btn ghost" data-act="brew">☕ Zaparz bez zapisu</button>
            ${prof ? `<button type="submit" class="btn primary">💾 ${drink ? "Zapisz zmiany" : "Dodaj do profilu"}</button>` : ""}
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
      ? `<div class="param-head"><span>Opcje</span><span class="badge exp" title="Opcje dodatkowe nie były weryfikowane na sprzęcie — ekspres może odrzucić przepis">eksperymentalne</span></div><div class="toggles">${prod.preselections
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
      toast(drink ? "Zapisano zmiany" : "Dodano kawę do profilu", "ok");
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

function pairCTA(title = "Ten komputer nie jest sparowany z ekspresem") {
  return `<article class="panel pair-cta">
      <div class="pair-icon" aria-hidden="true">🔗</div>
      <div class="grow"><h3>${esc(title)}</h3>
        <p class="muted small">Panel działa na nowym urządzeniu, więc ekspres jeszcze go nie zna. Sparuj go raz: wybierz ekspres, a potem naciśnij OK na jego wyświetlaczu.</p></div>
      <button class="btn primary" data-act="pair-open">🔗 Sparuj ekspres</button>
    </article>`;
}

function bindPairButtons(root) {
  $$('[data-act="pair-open"]', root).forEach((b) => (b.onclick = () => openPairDialog()));
}

function openPairDialog({ job = null, reason = "" } = {}) {
  if (!S.meta.can_pair) return toast("Symulator nie wymaga parowania", "info");
  let polling = false;
  const m = modal(`<div class="pair">
      <div class="pair-step" data-step="pick">
        <div class="pair-icon big" aria-hidden="true">🔗</div>
        <h2>${S.meta.paired ? "Sparuj ponownie" : "Sparuj z ekspresem"}</h2>
        <p class="muted">${esc(reason || "Ekspres i ten komputer muszą być w tej samej sieci WiFi. Po kliknięciu „Paruj” na wyświetlaczu ekspresu pojawi się prośba o połączenie.")}</p>
        ${S.meta.paired ? `<div class="danger-box"><strong>Uwaga</strong><p>Nowe parowanie zastąpi zapisane poświadczenia „${esc(S.meta.label)}” na tym komputerze.</p></div>` : ""}
        <div class="row pair-scan"><button type="button" class="btn ghost" data-act="scan">🔍 Szukaj w sieci</button><span class="muted small scan-note"></span></div>
        <div class="machine-list"></div>
        <form class="pair-form" autocomplete="off">
          <label class="field"><span>Adres IP ekspresu</span><input name="address" required inputmode="decimal" placeholder="np. 192.168.1.42" value="${esc(store.get("jura.pairAddress", ""))}"></label>
          <label class="field"><span>PIN (tylko jeśli ekspres go wymaga)</span><input name="pin" maxlength="16" placeholder="zostaw puste, jeśli brak"></label>
          <div class="row end"><button type="submit" class="btn primary">🔗 Paruj</button></div>
        </form>
      </div>
      <div class="pair-step hidden" data-step="wait">
        <div class="pair-wait" aria-hidden="true"><span class="pair-pulse"></span><span class="pair-icon big">☕</span></div>
        <h2>Naciśnij OK na ekspresie</h2>
        <p class="muted pair-msg">Łączę z modułem WiFi ekspresu…</p>
        <p class="pair-count"></p>
        <div class="row center"><button type="button" class="btn ghost" data-act="cancel">Anuluj</button></div>
      </div>
      <div class="pair-step hidden" data-step="end">
        <div class="pair-icon big pair-end-icon" aria-hidden="true"></div>
        <h2 class="pair-end-title"></h2>
        <p class="muted pair-end-msg"></p>
        <div class="row center"><button type="button" class="btn ghost hidden" data-act="retry">Spróbuj ponownie</button><button type="button" class="btn primary" data-act="finish">Gotowe</button></div>
      </div>
    </div>`, {
    onClose: () => {
      // Closing the dialog mid-wait must free the machine, not leave the job holding it.
      if (polling && m.dataset.job) api(`jobs/${m.dataset.job}/cancel`, { method: "POST" }).catch(() => {});
      polling = false;
    },
  });

  const show = (step) => $$(".pair-step", m).forEach((el) => el.classList.toggle("hidden", el.dataset.step !== step));
  const form = $(".pair-form", m);

  $('[data-act="scan"]', m).onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    $(".scan-note", m).textContent = "Szukam (ok. 3 s)…";
    $(".machine-list", m).innerHTML = "";
    try {
      const res = await api("pair/discover", { method: "POST" });
      $(".scan-note", m).textContent = res.warning || (res.machines.length ? `Znaleziono: ${res.machines.length}` : "Nie znaleziono. Wpisz adres IP ręcznie (widać go w ustawieniach routera).");
      $(".machine-list", m).innerHTML = res.machines.map((x) => `<button type="button" class="machine-pick" data-address="${esc(x.address)}">
          <span class="pair-icon" aria-hidden="true">☕</span><span class="grow"><strong>${esc(x.name || "Jura")}</strong><span class="muted small">${esc(x.address)}${x.fw ? ` · ${esc(x.fw)}` : ""}</span></span></button>`).join("");
      $$(".machine-pick", m).forEach((b) => (b.onclick = () => {
        form.address.value = b.dataset.address;
        $$(".machine-pick", m).forEach((x) => x.classList.toggle("on", x === b));
      }));
    } catch (err) {
      $(".scan-note", m).textContent = err.message;
    } finally { btn.disabled = false; }
  };

  const finish = async (cur) => {
    polling = false;
    show("end");
    const ok = cur.state === "done";
    $(".pair-end-icon", m).textContent = ok ? "✅" : cur.state === "cancelled" ? "✋" : "⚠️";
    $(".pair-end-title", m).textContent = ok ? "Sparowano!" : cur.state === "cancelled" ? "Anulowano" : "Nie udało się sparować";
    $(".pair-end-msg", m).textContent = cur.message || "";
    $('[data-act="retry"]', m).classList.toggle("hidden", ok);
    if (ok) {
      toast("Ekspres sparowany", "ok");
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
      $(".pair-msg", m).textContent = cur.message || "…";
      const left = Math.max(0, PAIR_SECONDS - Math.round((Date.now() - t0) / 1000));
      $(".pair-count", m).textContent = `${left} s`;
      if (["done", "cancelled", "error"].includes(cur.state)) return finish(cur);
      await sleep(800);
      try { cur = await api(`jobs/${start.id}`); } catch { /* transient */ }
    }
  };

  $('[data-act="cancel"]', m).onclick = async () => {
    const id = m.dataset.job;
    $(".pair-msg", m).textContent = "Przerywam…";
    try { if (id) await api(`jobs/${id}/cancel`, { method: "POST" }); } catch (e) { toast(e.message, "error"); }
  };
  $('[data-act="retry"]', m).onclick = () => show("pick");
  $('[data-act="finish"]', m).onclick = () => m.close();

  form.onsubmit = async (e) => {
    e.preventDefault();
    const address = form.address.value.trim();
    store.set("jura.pairAddress", address);
    try {
      const j = await api("pair", { method: "POST", body: { address, pin: form.pin.value.trim(), confirm: true } });
      m.dataset.job = j.id;
      follow(j);
    } catch (err) { toast(err.message, "error"); }
  };

  if (job) { m.dataset.job = job.id; follow(job); }
  else setTimeout(() => form.address.focus(), 50);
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
    <h2>${existing ? "Edytuj profil" : "Nowy profil"}</h2>
    <div class="avatar big" style="--c:${color}"><span>${emoji}</span></div>
    <label class="field"><span>Imię</span><input name="name" required maxlength="32" placeholder="np. Radek"></label>
    <div class="param-head"><span>Avatar</span></div>
    <div class="emoji-grid">${EMOJIS.map((e) => `<button type="button" data-e="${e}" class="${e === emoji ? "on" : ""}">${e}</button>`).join("")}</div>
    <div class="param-head"><span>Kolor</span></div>
    <div class="color-grid">${COLORS.map((c) => `<button type="button" data-c="${c}" style="--c:${c}" class="${c === color ? "on" : ""}"></button>`).join("")}</div>
    <div class="row end">${existing ? `<button type="button" class="btn danger ghost" data-act="del">Usuń profil</button>` : ""}
      <button class="btn primary" type="submit">${existing ? "Zapisz" : "Utwórz profil"}</button></div>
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
    if (!confirm(`Usunąć profil ${existing.name} razem z zapisanymi kawami?`)) return;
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
  profile: { title: "Moje kawy", icon: "☕", render: viewProfile },
  menu: { title: "Menu", icon: "📋", render: viewMenu },
  machine: { title: "Ekspres", icon: "📊", render: viewMachine },
  stats: { title: "Statystyki", icon: "📈", render: viewStats },
  care: { title: "Konserwacja", icon: "🧽", render: viewCare },
  settings: { title: "Ustawienia", icon: "⚙️", render: viewSettings },
  advanced: { title: "Wszystkie funkcje", icon: "🧪", render: viewAdvanced },
};
// Phones and tablets: these sit in the bottom bar, the rest behind "Więcej".
const TABS = ["profile", "menu", "machine", "stats"];
const MORE = ["care", "settings", "advanced"];

// Polish plural of "kawa": 1 kawa, 2–4 kawy (but 12–14 kaw), 5+ kaw.
function coffeesWord(n) {
  if (n === 1) return "kawa";
  const d = n % 10, t = n % 100;
  return d >= 2 && d <= 4 && !(t >= 12 && t <= 14) ? "kawy" : "kaw";
}

const brewDrink = (p, d) =>
  brew({ product: d.product, params: d.params, preselections: d.preselections, title: d.title, profile_id: p.id, drink_id: d.id });

const drinkPayload = (d, title = d.title) => ({
  title, note: d.note || "", product: d.product, params: d.params, preselections: d.preselections,
});

function viewProfile(el) {
  if (!S.profiles.length || !profile()) {
    el.innerHTML = `<section class="hero">
        <div class="hero-text"><h1>Kto dziś pije kawę?</h1>
        <p class="muted wide-only">Każdy domownik ma własny profil z ulubionymi napojami skonfigurowanymi pod siebie — moc, ilość, temperatura i pianka.</p>
        <p class="muted narrow-only">Wybierz swój profil.</p></div>
        <div class="hero-art">${drinkSVG("latte_macchiato", S.products.latte_macchiato)}</div>
      </section>
      <div class="profile-grid">
        ${S.profiles.map((p) => `<button class="profile-card" data-id="${p.id}" style="--c:${esc(p.color)}">
            <div class="avatar"><span>${esc(p.emoji)}</span></div><strong>${esc(p.name)}</strong>
            <span class="muted small wide-only">${p.drinks.length} ${coffeesWord(p.drinks.length)} · ${p.brews ?? 0} zaparzeń</span>
            <span class="muted small narrow-only">${p.drinks.length} ${coffeesWord(p.drinks.length)}</span></button>`).join("")}
        <button class="profile-card add" data-act="new"><div class="avatar"><span>＋</span></div><strong>Nowy profil</strong></button>
      </div>`;
    $$(".profile-card[data-id]", el).forEach((b) => (b.onclick = () => { selectProfile(b.dataset.id); render(); }));
    $('[data-act="new"]', el).onclick = () => openProfileDialog();
    return;
  }
  const p = profile();
  const last = p.drinks.filter((d) => d.last_brewed).sort((a, b) => b.last_brewed - a.last_brewed)[0];
  el.innerHTML = `<section class="profile-head" style="--c:${esc(p.color)}">
      <div class="avatar big"><span>${esc(p.emoji)}</span></div>
      <div class="ph-text"><h1>Cześć, ${esc(p.name)}!</h1>
      <p class="muted">${p.drinks.length ? `${p.drinks.length} ${coffeesWord(p.drinks.length)} · zaparzono ${p.brews ?? 0}×` : "Dodaj swoją pierwszą kawę — dopasuj ją dokładnie pod siebie."}</p></div>
      <div class="row end ph-actions">
        <button class="btn ghost" data-act="edit" aria-label="Edytuj profil">✏️<span> Profil</span></button>
        <button class="btn ghost" data-act="switch" aria-label="Zmień profil">👥<span> Zmień</span></button>
        <button class="btn primary ph-add" data-act="add">＋ Nowa kawa</button>
      </div>
    </section>
    ${last ? `<div class="again">
      <div class="again-art">${drinkSVG(last.product, S.products[last.product], last.params, { preselections: last.preselections, animate: false })}</div>
      <p><span class="muted small">Ostatnio · ${esc(whenLabel(last.last_brewed))}</span><strong>${esc(last.title)}</strong></p>
      <button class="btn primary" data-act="again">☕ Powtórz</button></div>` : ""}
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
              <button class="btn primary brew-btn" data-act="brew">☕ Parz</button>
              <button class="icon-btn" data-act="more" aria-label="Więcej opcji: ${esc(d.title)}" title="Więcej opcji">⋯</button>
            </div>
          </div></article>`).join("")}
      <button class="drink-card add" data-act="add"><span class="plus">＋</span><strong>Dodaj kawę</strong><span class="muted small wide-only">Wybierz napój i skonfiguruj</span></button>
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
      { icon: "✏️", label: "Edytuj", run: () => openEditor({ drink: d }) },
      { icon: "⧉", label: "Duplikuj", run: () => duplicateDrink(p, d) },
      others.length && { icon: "👥", label: "Kopiuj do innego profilu", run: () => copyDrinkTo(p, d, others) },
      idx > 0 && { icon: "↑", label: "Przesuń wcześniej", run: () => moveDrink(p, idx, idx - 1) },
      idx < p.drinks.length - 1 && { icon: "↓", label: "Przesuń dalej", run: () => moveDrink(p, idx, idx + 1) },
      { icon: "🔗", label: "Link do skrótu", run: () => openShortcut(p, d) },
      { icon: "🗑", label: "Usuń", danger: true, run: () => deleteDrink(p, d) },
    ],
  });
}

async function duplicateDrink(p, d) {
  try {
    await api(`profiles/${p.id}/drinks`, { method: "POST", body: drinkPayload(d, `${d.title} (kopia)`.slice(0, 40)) });
    toast(`Dodano kopię „${d.title}”`, "ok");
    await loadProfiles(); render();
  } catch (e) { toast(e.message, "error"); }
}

function copyDrinkTo(p, d, others) {
  actionSheet({
    title: `Kopiuj „${d.title}” do…`,
    items: others.map((o) => ({
      icon: esc(o.emoji),
      label: o.name,
      run: async () => {
        try {
          await api(`profiles/${o.id}/drinks`, { method: "POST", body: drinkPayload(d) });
          toast(`Skopiowano do profilu ${o.name}`, "ok");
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
  if (!confirm(`Usunąć „${d.title}”?`)) return;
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
      <h2>Link do „${esc(d.title)}”</h2>
      <p class="muted">Otwiera panel od razu na potwierdzeniu tej kawy w profilu ${esc(p.emoji)} ${esc(p.name)}.
        Bez potwierdzenia nic się nie zaparzy.</p>
      <div class="row"><input class="search grow" readonly value="${esc(url)}" aria-label="Link do skrótu"><button class="btn primary" data-act="copy">Kopiuj</button></div>
      <ul class="tips muted small">
        <li><b>iPhone:</b> aplikacja Skróty → nowy skrót → „Otwórz adresy URL” z tym linkiem → „Dodaj do ekranu początkowego”.</li>
        <li><b>Naklejka NFC:</b> zapisz link na naklejce (np. aplikacją NFC Tools) i przyklej ją przy ekspresie.</li>
        <li>Link zawiera adres tego komputera. Jeśli zmieni się jego IP, utwórz link ponownie.</li>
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
    toast("Skopiowano link", "ok");
  };
}

function viewStats(el) {
  const range = store.get("jura.statsRange", "30");
  el.innerHTML = `<section class="section-head row"><div><h1>Statystyki</h1>
      <p class="muted">Kawy zaparzone z tego panelu: kto, co i kiedy. Liczniki samego ekspresu są w zakładce „Ekspres”.</p></div>
      <div class="seg range" role="group" aria-label="Zakres">${[["7", "7 dni"], ["30", "30 dni"], ["all", "Wszystko"]]
        .map(([k, l]) => `<button type="button" data-range="${k}" class="${k === range ? "on" : ""}" aria-pressed="${k === range}">${l}</button>`).join("")}</div></section>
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
      <h3>Jeszcze nic tu nie ma</h3><p class="muted">Statystyki pojawią się po pierwszej kawie zaparzonej z panelu.</p>
      <a class="btn primary" href="#/profile">☕ Do moich kaw</a></article>`;
    return;
  }
  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const since = range === "all" ? 0 : now - Number(range) * 86400;
  const inRange = done.filter((e) => e.ts >= since);
  const failed = entries.filter((e) => e.ts >= since && e.state !== "done").length;
  const count = (from) => done.filter((e) => e.ts >= from).length;
  const kpis = [
    [count(startOfDay.getTime() / 1000), "dziś"],
    [count(now - 7 * 86400), "7 dni"],
    [count(now - 30 * 86400), "30 dni"],
    [done.length, "łącznie"],
  ];

  // Who drinks how much: current profile data when it still exists, else the snapshot.
  const people = new Map();
  inRange.forEach((e) => {
    const key = e.profile_id || "guest";
    const cur = S.profiles.find((x) => x.id === e.profile_id);
    const row = people.get(key) || {
      name: cur?.name ?? e.profile_name ?? "Bez profilu",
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

  box.innerHTML = `<div class="kpis">${kpis.map(([n, l], i) => `<div class="kpi" style="--i:${i}"><strong>${n}</strong><span>${l}</span></div>`).join("")}</div>
    <div class="dash">
      <article class="panel"><h3>Kto ile pije</h3><div class="bars people">${inRange.length
        ? bars(peopleRows, (r) => `<span class="who-cell"><span class="avatar xs" style="--c:${esc(r.color)}"><span>${esc(r.emoji)}</span></span>${esc(r.name)}</span>`)
        : `<p class="muted small">Brak kaw w tym okresie.</p>`}</div></article>
      <article class="panel span2"><h3>Ulubione kawy</h3><div class="bars">${inRange.length
        ? bars(topDrinks, (r) => `<span title="${esc(drinkLabel(r.product))}">${esc(r.title)} <span class="muted">${[...r.who].map(esc).join("")}</span></span>`)
        : `<p class="muted small">Brak kaw w tym okresie.</p>`}</div></article>
      <article class="panel span2"><h3>Godziny parzenia</h3>
        <p class="muted small">${inRange.length ? `Najwięcej kaw około ${peak}:00.` : "Brak kaw w tym okresie."}${failed ? ` Przerwane lub nieudane: ${failed}.` : ""}</p>
        <div class="hours" role="img" aria-label="Liczba kaw w każdej godzinie doby">${hours.map((n, h) => `<i style="--h:${(n / maxHour) * 100}%" class="${n ? "" : "zero"}" title="${h}:00 · ${n} ${coffeesWord(n)}"></i>`).join("")}</div>
        <div class="hours-axis" aria-hidden="true"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div></article>
      <article class="panel"><h3>Ostatnie parzenia</h3><ul class="recent">${recent.map((e) => {
        const cur = S.profiles.find((x) => x.id === e.profile_id);
        return `<li><span class="avatar xs" style="--c:${esc(cur?.color ?? e.profile_color ?? "#7c6a5e")}"><span>${esc(cur?.emoji ?? e.profile_emoji ?? "👤")}</span></span>
          <span class="grow"><strong>${esc(e.title)}</strong><span class="muted small">${esc(whenLabel(e.ts))}</span></span>
          <span title="${{ done: "Gotowe", cancelled: "Przerwane", error: "Błąd" }[e.state] ?? esc(e.state)}">${STATE_ICON[e.state] ?? "•"}</span></li>`;
      }).join("")}</ul></article>
    </div>`;
}

function viewMenu(el) {
  el.innerHTML = `<section class="section-head"><h1>Menu ekspresu</h1>
    <p class="muted">Wszystkie napoje dostępne w Twojej Jurze ${esc(S.meta.machine_type)}. Parz z ustawieniami domyślnymi albo dostosuj i zapisz do profilu.</p></section>
    <div class="menu-grid">${Object.keys(S.products).map((n, i) => {
      const prod = S.products[n];
      return `<article class="menu-card" style="--i:${i}" data-p="${n}">
        <div class="drink-art">${drinkSVG(n, prod, {})}</div>
        <span class="kicker">${esc(DRINKS[n]?.tag ?? "")}</span>
        <h3>${esc(drinkLabel(n))}</h3>
        <div class="row center">
          <button class="btn primary" data-act="brew">☕ Parz</button>
          <button class="btn ghost" data-act="custom">🎛 Dostosuj</button>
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
  if (!S.meta.paired) return unpairedView(el, "Stan ekspresu", "Stan, komunikaty i liczniki pojawią się po sparowaniu.");
  const d = S.meta.device || {};
  el.innerHTML = `<section class="section-head row"><div><h1>Stan ekspresu</h1>
      <p class="muted">${esc(d.name ? `„${d.name}” · ` : "")}${esc(S.meta.address)} · ${esc(S.meta.machine_type)}${d.fw ? ` · ${esc(d.fw)}` : ""}</p></div>
      <div class="row end grow"><button class="btn ghost" data-act="refresh">↻ Odśwież</button></div></section>
    <div class="dash">
      <article class="panel span3"><h3>Komunikaty</h3><div class="alerts"><div class="skeleton"></div></div></article>
      <article class="panel span2"><h3>Konserwacja — zużycie</h3><div class="gauges"><div class="skeleton"></div></div></article>
      <article class="panel"><h3>Szybkie akcje</h3><div class="quick">
        <p class="muted small quick-label">Panel ekspresu</p>
        <div class="quick-pair" role="group" aria-label="Panel ekspresu">
          <button class="btn ghost" data-cmd="lock">🔒 Zablokuj</button>
          <button class="btn ghost" data-cmd="unlock">🔓 Odblokuj</button>
        </div>
        <button class="btn ghost" data-cmd="cancel">⏹ Przerwij bieżący krok</button>
        <button class="btn ghost" data-cmd="restart">🔄 Restart modułu WiFi</button>
        <button class="btn ghost" data-cmd="power-off">⏻ Tryb czuwania</button>
      </div></article>
      <article class="panel span2"><h3>Statystyki napojów</h3><div class="bars"><div class="skeleton"></div></div></article>
      <article class="panel"><h3>Liczniki serwisowe</h3><div class="counters"><div class="skeleton"></div></div></article>
      <article class="panel span3"><h3>Urządzenie</h3><dl class="kv">
        ${Object.entries({ Nazwa: d.name, Firmware: d.fw, Sprzęt: d.hw, Artykuł: d.article, "Nr maszyny": d.machine_number, Produkcja: d.production, Profil: S.meta.machine_type, Tryb: S.meta.mode === "simulator" ? "SYMULATOR" : "prawdziwy ekspres" })
          .filter(([, v]) => v != null && v !== "").map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}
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
          ${st.alert_processes?.[a] ? `<button class="btn tiny" data-proc="${esc(st.alert_processes[a])}">Uruchom ${esc(t.process(st.alert_processes[a])[0].toLowerCase())}</button>` : ""}</div>`).join("")
      : `<div class="alert ok"><span class="dot"></span>Brak komunikatów</div>`;
    $$("[data-proc]", el).forEach((b) => (b.onclick = () => { location.hash = "#/care"; }));
    const mp = info.maintenance_percent;
    $(".gauges", el).innerHTML = [
      ["cleaning", "Czyszczenie"], ["filter_change", "Filtr"], ["descale", "Odkamienianie"],
    ].map(([k, label]) => ringSvg(mp[k], label, mp[k] > 100 ? "nie dotyczy (np. aktywny filtr)" : "")).join("");
    const mc = info.maintenance_counters;
    $(".counters", el).innerHTML = `<dl class="kv">${[
      ["cleaning", "Czyszczenia"], ["filter_change", "Wymiany filtra"], ["descale", "Odkamieniania"],
      ["cappu_rinse", "Płukania mleka"], ["coffee_rinse", "Płukania kawy"], ["cappu_clean", "Czyszczenia mleka"],
    ].map(([k, l]) => `<dt>${l}</dt><dd>${mc[k] ?? "—"}</dd>`).join("")}</dl>`;
  } catch (e) {
    $(".alerts", el).innerHTML = `<div class="alert bad"><span class="dot"></span>${esc(e.message)}</div>`;
    $(".gauges", el).innerHTML = $(".counters", el).innerHTML = "";
  }
  try {
    const br = (await api("read/brews")).value;
    const rows = Object.entries(br.by_name).filter(([n]) => S.products[n] || br.by_name[n] > 0).sort((a, b) => b[1] - a[1]);
    const max = Math.max(1, ...rows.map(([, v]) => v));
    $(".bars", el).innerHTML = `<p class="big-num">${br.total}<span class="muted small"> napojów łącznie</span></p>` +
      rows.map(([n, v], i) => `<div class="bar" style="--w:${(v / max) * 100}%;--i:${i}"><span>${esc(drinkLabel(n))}</span><div><i></i></div><b>${v}</b></div>`).join("");
  } catch (e) {
    $(".bars", el).innerHTML = `<p class="muted">${esc(e.message)}</p>`;
  }
}

const PROCESS_COMMAND = {
  cleaning: "clean", descale: "descale", filter_change: "filter-change",
  cappu_rinse: "cappu-rinse", cappu_clean: "cappu-clean",
};

function unpairedView(el, title, text) {
  el.innerHTML = `<section class="section-head"><h1>${esc(title)}</h1><p class="muted">${esc(text)}</p></section>${pairCTA()}`;
  bindPairButtons(el);
}

function viewCare(el) {
  if (!S.meta.paired) return unpairedView(el, "Konserwacja", "Procesy konserwacji uruchomisz po sparowaniu z ekspresem.");
  if (!S.info) api("read/info").then((r) => { S.info = r.value; rememberStatus(r.value.status); if (location.hash.startsWith("#/care")) viewCare(el); }).catch(() => {});
  el.innerHTML = `<section class="section-head"><h1>Konserwacja</h1>
    <p class="muted">Procesy uruchamiane zdalnie. Każdy wymaga potwierdzenia i Twojej obecności przy ekspresie (tabletki, odkamieniacz, pojemnik na wodę). Po starcie panel prowadzi krok po kroku.</p></section>
    <div class="care-grid">${S.meta.processes.map((p, i) => {
      const [name, desc, icon] = t.process(p);
      const alerting = S.info?.status?.alert_processes && Object.values(S.info.status.alert_processes).includes(p);
      return `<article class="care-card ${alerting ? "alerting" : ""}" style="--i:${i}" data-p="${p}">
        <div class="care-icon">${icon}</div><h3>${esc(name)}</h3><p class="muted small">${esc(desc)}</p>
        ${alerting ? `<span class="badge warn">Ekspres o to prosi</span>` : ""}
        <button class="btn primary" data-act="start">Uruchom</button></article>`;
    }).join("")}</div>
    <article class="panel pair-cta"><div class="pair-icon" aria-hidden="true">👀</div>
      <div class="grow"><h3>Proces już trwa? <span class="badge exp">eksperymentalne</span></h3>
      <p class="muted small">Jeśli proces uruchomiono na ekspresie albo zamknięto okno kreatora, panel może go dalej śledzić i potwierdzać kroki.</p></div>
      <button class="btn ghost" data-act="watch">👀 Śledź trwający proces</button></article>`;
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
  const [name, , icon] = proc ? t.process(proc) : ["Trwający proces", "", "⚙️"];
  let open = true;
  let last = null;
  let steps = 0;
  const m = modal(`<div class="wizard">
      <div class="care-icon wiz-icon" aria-hidden="true">${icon}</div>
      <h2>${esc(name)} <span class="badge exp">eksperymentalne</span></h2>
      <p class="wiz-step" aria-live="polite">Czekam na stan ekspresu…</p>
      <div class="wiz-bar"><i></i></div>
      <p class="muted small wiz-hint">Ten sam krok pokazuje wyświetlacz ekspresu. Zamknięcie okna nie przerywa procesu.</p>
      <div class="brew-log wiz-log"></div>
      <div class="row center wrap wiz-actions">
        <button class="btn primary hidden" data-act="accept">✅ Zrobione, dalej</button>
        <button class="btn ghost" data-act="next">⏭ Następny krok</button>
        <button class="btn danger ghost" data-act="cancel">⏹ Przerwij</button>
      </div>
      <button class="btn tiny ghost wiz-skip" data-act="skip">⏩ Pomiń krok quality assistant</button>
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
    $(".wiz-actions", m).innerHTML = `<button class="btn primary" data-act="close">Zamknij</button>`;
    $(".wiz-skip", m).remove();
    $('[data-act="close"]', m).onclick = () => m.close();
    S.info = null;
    if (ok) toast(`${name}: zakończono`, "ok");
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
      danger: "Ekspres pominie krok, o który prosi (np. tabletkę albo opróżnienie tacki). Rób to tylko, jeśli krok jest już wykonany.",
      icon: "⏭", cta: "Pomiń krok",
    });
    if (ok) send(cmd);
  };
  $('[data-act="next"]', m).onclick = () => confirmSkip("process-next", "Przejść do następnego kroku?");
  $('[data-act="skip"]', m).onclick = () => confirmSkip("skip-quality-step", "Pominąć krok quality assistant?");
  $('[data-act="cancel"]', m).onclick = async () => { if (await send("cancel")) finish("Przerwano proces.", false); };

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
        $(".wiz-step", m).textContent = "Brak trwającego procesu";
        const again = document.createElement("button");
        again.className = "btn primary";
        again.textContent = "↻ Sprawdź ponownie";
        again.onclick = () => { again.remove(); $(".wiz-step", m).textContent = "Czekam na stan ekspresu…"; watch(); };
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
      if (v.cancelled) return finish("Proces przerwany na ekspresie.", false);
      if (v.completed || last?.terminal) return finish(`${last ? t.step(last) : "Zakończono"} ✅`, true);
    }
  };
  watch();
}

function backupPanel() {
  return `<article class="panel backup"><h3>Kopia zapasowa profili</h3>
    <p class="muted small">Profile domowników i ich kawy w jednym pliku JSON, np. przed przeniesieniem panelu na inny komputer.
      Historia parzeń i parowanie z ekspresem nie wchodzą do kopii.</p>
    <div class="row wrap"><a class="btn ghost" href="/api/profiles/export" download>⬇️ Pobierz kopię</a>
      <label class="btn ghost file-btn">⬆️ Wczytaj kopię<input type="file" accept="application/json,.json" hidden></label></div></article>`;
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
      return toast("To nie jest plik kopii (niepoprawny JSON)", "error");
    }
    const n = Array.isArray(data?.profiles) ? data.profiles.length : 0;
    if (!n) return toast("W pliku nie ma profili", "error");
    const run = async (mode) => {
      try {
        const res = await api("profiles/import", { method: "POST", body: { mode, data } });
        toast(`Wczytano profile: ${res.profiles}, kawy: ${res.drinks}`, "ok");
        await loadProfiles();
        render();
      } catch (e) { toast(e.message, "error"); }
    };
    actionSheet({
      title: `Wczytać ${n} ${n === 1 ? "profil" : "profile"}?`,
      sub: esc(file.name),
      items: [
        { icon: "➕", label: "Dodaj do obecnych profili", run: () => run("merge") },
        {
          icon: "♻️", label: "Zastąp wszystkie profile", danger: true,
          run: async () => {
            const ok = await confirmAction({
              title: "Zastąpić wszystkie profile?",
              danger: `Obecne profile (${S.profiles.length}) i ich kawy zostaną usunięte i zastąpione kopią z pliku.`,
              icon: "♻️", cta: "Zastąp",
            });
            if (ok) run("replace");
          },
        },
      ],
    });
  };
}

async function viewSettings(el) {
  if (!S.meta.paired) {
    unpairedView(el, "Ustawienia ekspresu", "Ustawienia są odczytywane z ekspresu, więc najpierw go sparuj.");
    el.insertAdjacentHTML("beforeend", backupPanel());
    return bindBackup(el);
  }
  el.innerHTML = `<section class="section-head"><h1>Ustawienia ekspresu</h1>
    <p class="muted">Odczytane bezpośrednio z ekspresu. Każda zmiana jest zapisywana dopiero po potwierdzeniu.</p></section>
    <div class="settings-grid"><div class="skeleton tall"></div></div>
    <article class="panel wifi"><h3>Moduł WiFi (Smart Connect)</h3>
      <p class="muted small">Zmiana SSID lub hasła może odciąć ekspres od sieci — przywrócenie wymaga konfiguracji przy ekspresie. Zmiana PIN-u wpływa na panel ekspresu.</p>
      <div class="wifi-grid">
        ${[["set-name", "Nazwa modułu", "np. Kawiarka"], ["set-pin", "PIN panelu", "nowy PIN"], ["set-ssid", "SSID sieci WiFi", "nazwa sieci"], ["set-password", "Hasło WiFi", "hasło"]]
          .map(([c, l, ph]) => `<form class="inline-form" data-cmd="${c}"><label class="field"><span>${l}</span>
            <input ${c === "set-password" ? 'type="password"' : ""} required maxlength="64" placeholder="${ph}"></label>
            <button class="btn ghost">Zapisz</button></form>`).join("")}
      </div></article>
    ${S.meta.can_pair ? `<article class="panel pair-cta">
      <div class="pair-icon" aria-hidden="true">🔗</div>
      <div class="grow"><h3>Parowanie</h3><p class="muted small">Sparowany jako „${esc(S.meta.label)}” · ${esc(S.meta.address)}. Sparuj ponownie, jeśli ekspres odrzuca połączenie albo zmienił adres IP.</p></div>
      <button class="btn ghost" data-act="pair-open">🔗 Sparuj ponownie</button></article>` : ""}
    ${backupPanel()}`;
  bindPairButtons(el);
  bindBackup(el);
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
      : `<select>${current == null ? `<option value="">— nieznane (${esc(r.raw || "brak")}) —</option>` : ""}${s.items.map((it) => `<option value="${esc(it.name)}" ${it.name === current ? "selected" : ""}>${esc(t.item(it.name))}</option>`).join("")}</select>`;
    return `<article class="setting" style="--i:${i}" data-name="${s.name}"><h3>${esc(t.setting(s.name))}</h3>
      <p class="muted small">Teraz: <b>${esc(current != null ? (s.kind === "step_slider" ? current : t.item(current)) : r.raw ? `0x${r.raw}` : "?")}</b></p>
      <div class="setting-input">${input}</div><button class="btn ghost" disabled>Zapisz</button></article>`;
  }).join("");
  $$(".setting", el).forEach((card) => {
    const ctl = $("select, input", card);
    const btn = $("button", card);
    const out = $("output", card);
    ctl.oninput = () => { btn.disabled = false; if (out) out.textContent = ctl.value; };
    btn.onclick = async () => {
      const res = await runCommand("setting", [card.dataset.name, ctl.value]);
      if (res) { toast("Zapisano ustawienie", "ok"); viewSettings(el); }
    };
  });
}

function viewAdvanced(el) {
  if (!S.meta.paired) return unpairedView(el, "Wszystkie funkcje API", "Komendy trafiają do ekspresu, więc najpierw go sparuj.");
  const cmds = S.meta.commands;
  const group = (c) => (c.unsupported ? "unsupported" : c.destructive ? "destructive" : "read");
  el.innerHTML = `<section class="section-head row"><div><h1>Wszystkie funkcje API</h1>
      <p class="muted">${cmds.length} komend biblioteki jura-connect. Komendy oznaczone ⚠️ zmieniają stan ekspresu i wymagają potwierdzenia, a <span class="badge exp">eksperymentalne</span> nie były testowane na prawdziwym sprzęcie.</p></div>
      <input class="search grow" placeholder="Szukaj komendy…" type="search"></section>
    <div class="adv">
      <div class="cmd-list">${["read", "destructive", "unsupported"].map((g) => {
        const items = cmds.filter((c) => group(c) === g);
        if (!items.length) return "";
        return `<h4>${{ read: "Odczyt i bezpieczne", destructive: "⚠️ Zmieniające stan", unsupported: "Niedostępne w panelu" }[g]}</h4>` +
          items.map((c) => `<details class="cmd" data-name="${c.name}"><summary>
            <code>${esc(c.name)}</code>${c.experimental ? `<span class="badge exp">eksp.</span>` : ""}${c.dynamic ? `<span class="badge">zapis ⚠️</span>` : ""}
            <span class="muted small">${esc(c.description)}</span></summary>
            <form class="cmd-form">${c.arguments.map((a) => `<label class="field small"><span>${esc(a.name)}${a.optional ? " (opcjonalny)" : ""}</span>
              <input name="${esc(a.name)}" ${a.optional ? "" : "required"} placeholder="${esc(a.help)}"></label>`).join("")}
              ${c.unsupported ? `<p class="muted small">${esc(c.unsupported)}</p>` : c.job_only ? `<button type="button" class="btn primary" data-act="editor">Otwórz kreator kawy</button>` : `<button class="btn ${c.destructive ? "danger" : "primary"}">Uruchom</button>`}
            </form></details>`).join("");
      }).join("")}</div>
      <div class="console-wrap"><div class="row"><h3 class="grow">Konsola</h3><button class="btn tiny ghost" data-act="clear">Wyczyść</button></div><pre class="console big"></pre></div>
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
      log(res ? `> ${name} ${args.join(" ")}\n${res.text}` : `> ${name}: anulowano / błąd`);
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
      title: `Wykonać „${name}${args.length ? " " + args.join(" ") : ""}”?`,
      danger: (spec?.danger || e.message).replace(/\nRe-run with.*$/s, ""),
      text: spec?.experimental ? `<span class="badge exp">eksperymentalne</span> Ta funkcja nie była testowana na prawdziwym sprzęcie.` : "",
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
    : `<span class="avatar sm"><span>👤</span></span><span>Wybierz profil</span>`;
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
    title: "Więcej",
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
  if (!d) return toast("Nie znaleziono tej kawy. Może została usunięta.", "error");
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
    main.insertAdjacentHTML("afterbegin", `<div class="pair-banner"><span>🔗</span><p><strong>Ekspres niesparowany.</strong> Profile i kawy możesz już ustawiać, ale parzenie zadziała po sparowaniu.</p><button class="btn primary" data-act="pair-open">Sparuj ekspres</button></div>`);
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
    pill.querySelector("span").textContent = pairing ? "Parowanie…" : g.busy ? `Parzy: ${g.job?.title ?? "…"}` : !S.meta.paired ? "Niesparowany" : g.connected ? "Połączony" : "Gotowy";
    if (g.machine?.at) { S.machine = g.machine; renderBadges(); }
  } catch {
    $("#conn").className = "pill off";
    $("#conn span").textContent = "Serwer offline";
  }
}

function renderMode() {
  const mode = $("#mode");
  const full = S.meta.mode === "simulator" ? "SYMULATOR"
    : !S.meta.paired ? "NIESPAROWANY"
    : S.meta.device?.name ? `„${S.meta.device.name}”` : S.meta.address;
  // Phones show the machine's IP under "Jura"; the name stays on wider screens.
  const short = S.meta.mode === "simulator" || !S.meta.paired ? full : String(S.meta.address).split(":")[0];
  mode.innerHTML = `<span class="wide-only">${esc(full)}</span><span class="narrow-only">${esc(short)}</span>`;
  mode.title = S.meta.paired && S.meta.mode !== "simulator" ? `${full} · ${S.meta.address}` : full;
  mode.classList.toggle("sim", S.meta.mode === "simulator" || !S.meta.paired);
  $("#pair-side").classList.toggle("hidden", S.meta.paired || !S.meta.can_pair);
}

async function reloadMeta() {
  try {
    S.meta = await api("meta");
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

async function boot() {
  const badge = (k) => (k === "machine" ? `<b class="nav-badge hidden" data-badge></b>` : "");
  $(".side nav").innerHTML = Object.entries(VIEWS)
    .map(([k, v]) => `<a href="#/${k}" data-view="${k}"><span class="ico">${v.icon}</span><span>${v.title}</span>${badge(k)}</a>`)
    .join("");
  $(".tabbar").innerHTML = TABS
    .map((k) => `<a href="#/${k}" data-view="${k}"><span class="ico" aria-hidden="true">${VIEWS[k].icon}${badge(k)}</span><span>${VIEWS[k].title}</span></a>`)
    .join("") + `<button type="button" data-view="more" aria-haspopup="dialog"><span class="ico" aria-hidden="true">⋯</span><span>Więcej</span></button>`;
  $('.tabbar [data-view="more"]').onclick = openMore;
  try {
    S.meta = await api("meta");
  } catch (e) {
    $("#view").innerHTML = `<div class="alert bad"><span class="dot"></span>Nie mogę połączyć się z serwerem: ${esc(e.message)}</div>`;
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
  try {
    const g = await api("gateway");
    if (g.job && ["queued", "running"].includes(g.job.state)) {
      if (g.job.kind === "pair") openPairDialog({ job: g.job });
      else followJob(g.job, { product: g.job.product, params: {}, preselections: [], title: g.job.title });
    }
  } catch { /* server offline: pollGateway shows it */ }
  pollGateway();
  setInterval(pollGateway, 4000);
}

boot();
