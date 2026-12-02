// Parametric SVG illustrations for every EF1120 product.
// Layers are drawn inside a clipped glass so the preview reacts live to
// water amount (fill height), milk/foam time (layer thickness),
// strength (coffee colour) and temperature (steam).

const GLASSES = {
  // top width, bottom width, height, bottom radius, handle, saucer, ceramic rim
  shot:    { wt: 74,  wb: 60, h: 78,  r: 12, handle: false, saucer: true,  cap: 70 },
  cup:     { wt: 104, wb: 74, h: 96,  r: 22, handle: true,  saucer: true,  cap: 160 },
  mug:     { wt: 96,  wb: 92, h: 118, r: 14, handle: true,  saucer: false, cap: 220 },
  tulip:   { wt: 118, wb: 66, h: 98,  r: 28, handle: true,  saucer: true,  cap: 200 },
  gibraltar: { wt: 82, wb: 70, h: 86, r: 10, handle: false, saucer: false, cap: 120 },
  tall:    { wt: 76,  wb: 66, h: 168, r: 12, handle: false, saucer: false, cap: 300 },
  carafe:  { wt: 84,  wb: 84, h: 150, r: 16, handle: true,  saucer: false, cap: 320 },
};

export const DRINKS = {
  espresso:            { label: "Espresso",           glass: "shot",      tag: "Intensywne",  layers: [["coffee", 1], ["crema", 0.18]] },
  espresso_doppio:     { label: "Espresso doppio",    glass: "gibraltar", tag: "Podwójne",    layers: [["coffee", 1], ["crema", 0.14]] },
  coffee:              { label: "Kawa",               glass: "cup",       tag: "Klasyka",     layers: [["coffee", 1], ["crema", 0.08]] },
  lungo:               { label: "Lungo",              glass: "cup",       tag: "Długie",      layers: [["coffee", 1], ["crema", 0.06]] },
  americano:           { label: "Americano",          glass: "mug",       tag: "Z wodą",      layers: [["americano", 1], ["crema", 0.05]] },
  cortado:             { label: "Cortado",            glass: "gibraltar", tag: "Pół na pół",  layers: [["coffee", 0.5], ["milk", 0.45], ["foam", 0.1]], art: true },
  espresso_macchiato:  { label: "Espresso macchiato", glass: "shot",      tag: "Kropla pianki", layers: [["coffee", 0.7], ["foam", 0.32]] },
  cappuccino:          { label: "Cappuccino",         glass: "tulip",     tag: "Aksamitne",   layers: [["coffee", 0.35], ["milk", 0.3], ["foam", 0.42]], art: true },
  flat_white:          { label: "Flat white",         glass: "tulip",     tag: "Mleczne",     layers: [["coffee", 0.42], ["milk", 0.5], ["foam", 0.08]], art: true },
  latte_macchiato:     { label: "Latte macchiato",    glass: "tall",      tag: "Warstwowe",   layers: [["milk", 0.5], ["coffee", 0.22], ["foam", 0.36]] },
  milk_foam:           { label: "Pianka mleczna",     glass: "tall",      tag: "Bez kawy",    layers: [["milk", 0.32], ["foam", 0.7]] },
  hotwater_portion_normal: { label: "Gorąca woda",    glass: "carafe",    tag: "Do herbaty",  layers: [["water", 1]] },
};

const EXTRA_LABELS = {
  powderproduct: "Kawa mielona",
  "2x_espresso": "2× espresso",
  "2x_coffee": "2× kawa",
  hotwater_portion_normal: "Gorąca woda",
};

export function drinkLabel(name) {
  return DRINKS[name]?.label ?? EXTRA_LABELS[name] ?? name.replace(/_/g, " ");
}

const mix = (a, b, t) => {
  const pa = a.match(/\w\w/g).map((h) => parseInt(h, 16));
  const pb = b.match(/\w\w/g).map((h) => parseInt(h, 16));
  return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("");
};

function paramValue(product, params, kind) {
  const def = product?.params?.find((p) => p.kind === kind);
  if (!def) return null;
  const raw = params?.[kind] ?? def.default;
  const num = Number(raw);
  return Number.isFinite(num) ? num : raw;
}

function paramRatio(product, params, kind) {
  const def = product?.params?.find((p) => p.kind === kind);
  if (!def || def.minimum == null) return 1;
  const v = Number(params?.[kind] ?? def.default);
  return Math.max(0.35, Math.min(1.9, v / Number(def.default || 1)));
}

let uid = 0;

/**
 * @param {string} name     product name (EF1120 catalogue)
 * @param {object} product  product definition from /api/meta (params, defaults)
 * @param {object} params   {kind: value} overrides
 * @param {object} opts     {preselections, progress (0..1|null), size, animate}
 */
export function drinkSVG(name, product, params = {}, opts = {}) {
  const spec = DRINKS[name] ?? { glass: "cup", layers: [["coffee", 1]] };
  const g = GLASSES[spec.glass];
  const id = `d${++uid}`;
  const presel = opts.preselections ?? [];
  const cx = 100;
  const bottom = 196 - (g.saucer ? 10 : 0);
  const top = bottom - g.h;

  // -- colours ----------------------------------------------------------
  const strength = Number(paramValue(product, params, "coffee_strength") ?? 6);
  let coffee = mix("b07446", "2b150b", Math.min(1, Math.max(0, (strength - 1) / 9)));
  if (presel.includes("lightbrew")) coffee = mix(coffee.slice(1), "c89466", 0.35);
  const colors = {
    coffee,
    americano: mix(coffee.slice(1), "a66a3e", 0.45),
    crema: mix(coffee.slice(1), "e0a463", 0.6),
    milk: "#f3e3cc",
    foam: presel.includes("sweetfoam") ? "#fff1d6" : "#fffaf2",
    water: "#cfe9ff",
  };

  // -- layer heights ------------------------------------------------------
  const waterR = paramRatio(product, params, "water_amount");
  const milkR = Math.max(
    paramRatio(product, params, "milk_foam_amount"),
    paramRatio(product, params, "milk_amount"),
  );
  const raw = spec.layers.map(([kind, amount]) => {
    let a = amount;
    if (kind === "coffee" || kind === "americano" || kind === "water") a *= waterR;
    if (kind === "milk" || kind === "foam") a *= milkR;
    return [kind, a];
  });
  const total = raw.reduce((s, [, a]) => s + a, 0);
  const fill = Math.max(0.3, Math.min(0.93, 0.7 * (total / spec.layers.reduce((s, [, a]) => s + a, 0))));
  const inner = g.h - 8;
  let y = bottom - 4;
  const rects = [];
  raw.forEach(([kind, a], i) => {
    const hgt = (a / total) * inner * fill;
    y -= hgt;
    rects.push({ kind, y, h: hgt + 1.5, i });
  });
  const surfaceY = y;

  // -- glass path -----------------------------------------------------------
  const lt = cx - g.wt / 2, rt = cx + g.wt / 2, lb = cx - g.wb / 2, rb = cx + g.wb / 2;
  const glass = `M${lt},${top} L${lb},${bottom - g.r} Q${lb},${bottom} ${lb + g.r},${bottom} L${rb - g.r},${bottom} Q${rb},${bottom} ${rb},${bottom - g.r} L${rt},${top} Z`;
  const anim = opts.animate !== false;

  const layerSvg = rects
    .map((r) => {
      const style = anim ? `style="animation-delay:${0.15 + r.i * 0.22}s"` : "";
      let extra = "";
      if (r.kind === "foam") {
        const dots = Array.from({ length: 9 }, (_, k) => {
          const bx = lt + 8 + ((k * 37) % (g.wt - 16));
          const by = r.y + 4 + ((k * 13) % Math.max(4, r.h - 6));
          return `<circle cx="${bx}" cy="${by}" r="${1 + (k % 3) * 0.7}" fill="#fff" opacity=".7"/>`;
        }).join("");
        extra = dots;
      }
      return `<g class="layer ${anim ? "rise" : ""}" ${style}><rect x="${cx - 80}" y="${r.y}" width="160" height="${r.h}" fill="${colors[r.kind]}"/>${extra}</g>`;
    })
    .join("");

  // surface ellipse + optional latte art
  const sw = (g.wt - (g.wt - g.wb) * ((surfaceY - top) / g.h)) / 2 - 2;
  const topKind = rects[rects.length - 1]?.kind;
  let surface = `<ellipse class="surface ${anim ? "rise" : ""}" style="animation-delay:${0.2 + rects.length * 0.22}s" cx="${cx}" cy="${surfaceY + 1}" rx="${sw}" ry="${Math.max(3, sw * 0.16)}" fill="${mix(colors[topKind].slice(1), "ffffff", 0.18)}"/>`;
  if (spec.art) {
    surface += `<path class="art ${anim ? "rise" : ""}" style="animation-delay:${0.4 + rects.length * 0.22}s" d="M${cx},${surfaceY + 5} c-9,-4 -12,-10 -6,-12 c3,-1 5,1 6,3 c1,-2 3,-4 6,-3 c6,2 3,8 -6,12 z" fill="${colors.crema}" opacity=".75"/>`;
  }
  if (presel.includes("sweetfoam") && rects.some((r) => r.kind === "foam")) {
    surface += `<path d="M${cx - sw * 0.6},${surfaceY + 1} q${sw * 0.3},-4 ${sw * 0.6},0 t${sw * 0.6},0" stroke="#c9822f" stroke-width="2" fill="none" opacity=".8"/>`;
  }

  // -- progress mask (brewing overlay) --------------------------------------
  const progress = opts.progress;
  const maskH = progress == null ? 400 : Math.max(0, (bottom - surfaceY + 4) * progress);
  const mask = `<clipPath id="${id}p"><rect class="progress-rect" x="0" y="${bottom - maskH}" width="200" height="${maskH + 4}"/></clipPath>`;

  // -- steam ------------------------------------------------------------------
  const temp = paramValue(product, params, "temperature");
  const wisps = temp === "low" ? 1 : temp === "high" ? 3 : name === "milk_foam" ? 1 : 2;
  const steam = Array.from({ length: wisps }, (_, k) => {
    const x = cx - 16 + k * 16;
    return `<path class="steam" style="animation-delay:${k * 0.7}s" d="M${x},${top - 8} c-8,-10 8,-16 0,-26 c-8,-10 8,-16 0,-26" />`;
  }).join("");

  // -- handle / saucer ----------------------------------------------------------
  const handle = g.handle
    ? `<path d="M${rt - 4},${top + g.h * 0.22} c26,-2 30,${g.h * 0.42} 0,${g.h * 0.5}" class="glass-stroke" fill="none" stroke-width="7"/>`
    : "";
  const saucer = g.saucer
    ? `<ellipse cx="${cx}" cy="${bottom + 6}" rx="${g.wt * 0.78}" ry="9" class="saucer"/><ellipse cx="${cx}" cy="${bottom + 3}" rx="${g.wb * 0.62}" ry="4" class="saucer-in"/>`
    : `<ellipse cx="${cx}" cy="${bottom + 6}" rx="${g.wb * 0.7}" ry="5" class="shadow"/>`;

  return `
<svg class="drink-svg" viewBox="0 0 200 220" role="img" aria-label="${drinkLabel(name)}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <clipPath id="${id}c"><path d="${glass}"/></clipPath>
    ${mask}
    <linearGradient id="${id}g" x1="0" x2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".28"/>
      <stop offset=".25" stop-color="#fff" stop-opacity=".06"/>
      <stop offset=".8" stop-color="#fff" stop-opacity=".02"/>
      <stop offset="1" stop-color="#fff" stop-opacity=".18"/>
    </linearGradient>
  </defs>
  <g class="steam-group">${steam}</g>
  ${saucer}
  ${handle}
  <path d="${glass}" class="glass-back"/>
  <g clip-path="url(#${id}c)"><g clip-path="url(#${id}p)">${layerSvg}${surface}</g></g>
  <path d="${glass}" fill="url(#${id}g)" class="glass-stroke"/>
  <path d="M${lt + 8},${top + 10} L${lb + 8},${bottom - g.r - 6}" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/>
</svg>`;
}

/** Update the brewing mask of an already rendered SVG (0..1). */
export function setDrinkProgress(svgEl, fraction, product, params, name) {
  if (!svgEl) return;
  const rect = svgEl.querySelector(".progress-rect");
  if (!rect) return;
  const spec = DRINKS[name] ?? DRINKS.coffee;
  const g = GLASSES[spec.glass];
  const bottom = 196 - (g.saucer ? 10 : 0);
  const h = (g.h + 8) * Math.max(0, Math.min(1, fraction));
  rect.setAttribute("y", String(bottom - h));
  rect.setAttribute("height", String(h + 4));
}
