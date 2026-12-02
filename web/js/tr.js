// Translations: tr(key, params), plural forms, dates, the panel language.
//
// Dictionaries live in ./locales/<code>.js as flat {key: text} objects.
// Texts are plain text: callers escape them before putting them into HTML.
// "{name}" is replaced by params.name. A plural entry is an object of
// Intl.PluralRules forms ({one, few, many, other}) picked by params.n.
// Missing keys fall back to Polish, then to the key itself (visible in tests).

import pl from "./locales/pl.js";
import en from "./locales/en.js";
import de from "./locales/de.js";

export const LOCALES = {
  pl: { name: "Polski", tag: "pl-PL", dict: pl },
  en: { name: "English", tag: "en-GB", dict: en },
  de: { name: "Deutsch", tag: "de-DE", dict: de },
};

const STORE_KEY = "jura.lang";

function stored() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)); } catch { return null; }
}

function detect() {
  const saved = stored();
  if (saved && LOCALES[saved]) return saved;
  for (const l of navigator.languages || [navigator.language || ""]) {
    const code = String(l).slice(0, 2).toLowerCase();
    if (LOCALES[code]) return code;
  }
  return "pl";
}

let lang = detect();
const plurals = {};
const rules = (code) => (plurals[code] ??= new Intl.PluralRules(LOCALES[code].tag));

export const getLang = () => lang;
export const langTag = () => LOCALES[lang].tag;

/** Switch the panel language on this device (the caller re-renders). */
export function setLang(code) {
  if (!LOCALES[code]) return;
  lang = code;
  try { localStorage.setItem(STORE_KEY, JSON.stringify(code)); } catch { /* private mode */ }
  document.documentElement.lang = code;
}

function lookup(key) {
  const own = LOCALES[lang].dict[key];
  if (own != null) return [own, lang];
  const base = pl[key];
  return base != null ? [base, "pl"] : [null, null];
}

function fill(text, params) {
  return text.replace(/\{(\w+)\}/g, (m, k) => (params[k] != null ? String(params[k]) : m));
}

/** The text for `key` in the current language, with {placeholders} filled. */
export function tr(key, params = {}) {
  let [v, from] = lookup(key);
  if (v == null) return key;
  if (typeof v === "object") {
    const form = rules(from).select(Number(params.n ?? 0));
    v = v[form] ?? v.other ?? Object.values(v)[0];
  }
  return fill(String(v), params);
}

/** Like tr(), but undefined when no dictionary has the key (for optional labels). */
export function trOpt(key, params = {}) {
  return lookup(key)[0] == null ? undefined : tr(key, params);
}

/** A message the server sent with a code: translated if known, else its own text. */
export function trServer(code, params, fallback) {
  if (!code) return fallback;
  const extra = code === "unsupported" ? { reason: trOpt(`cmd.unsupported.${params?.name}`) ?? params?.reason } : {};
  return trOpt(`srv.${code}`, { ...(params || {}), ...extra }) ?? fallback;
}

export const fmtTime = (ts) => new Date(ts * 1000).toLocaleTimeString(langTag(), { hour: "2-digit", minute: "2-digit" });
export const fmtDate = (ts) => new Date(ts * 1000).toLocaleDateString(langTag(), { day: "numeric", month: "short" });
export const fmtNumber = (n) => Number(n).toLocaleString(langTag());

/** "dziś 8:12", "wczoraj 19:03", "3 dni temu", "12 lis" (and the same in other languages). */
export function whenLabel(ts) {
  const d = new Date(ts * 1000);
  const now = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  const time = fmtTime(ts);
  if (diff <= 0) return tr("when.today", { time });
  if (diff === 1) return tr("when.yesterday", { time });
  if (diff < 7) return tr("when.days_ago", { n: diff });
  return fmtDate(ts);
}

document.documentElement.lang = lang;
