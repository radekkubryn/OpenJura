// Labels for the machine's snake_case identifiers (alerts, process states,
// settings, parameters), from the dictionaries in ./locales. Anything not
// listed falls back to a humanised form of the identifier.

import { tr, trOpt } from "./tr.js";

const PROCESS_ICONS = { cleaning: "🧼", descale: "💧", filter_change: "🔁", cappu_rinse: "🥛", cappu_clean: "✨" };

const human = (s) => String(s).replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export const t = {
  alert: (k) => trOpt(`alert.${k}`) ?? human(k),
  state: (k) => trOpt(`state.${k}`) ?? human(String(k).toLowerCase()),
  setting: (k) => trOpt(`setting.${k}`) ?? human(k),
  item: (k) => trOpt(`item.${k}`) ?? k,
  process: (k) => [trOpt(`process.${k}`) ?? human(k), trOpt(`process.${k}.desc`) ?? "", PROCESS_ICONS[k] ?? "⚙️"],
  param: (k) => trOpt(`param.${k}`) ?? human(k),
  temp: (k) => trOpt(`temp.${k}`) ?? k,
  presel: (k) => trOpt(`presel.${k}`) ?? human(k),
  // One step of a maintenance process, as decoded by process-watch.
  step: (s) => {
    const state = s?.progress?.state;
    const name = String(s?.name ?? "");
    return (state && trOpt(`state.${state}`))
      ?? trOpt(`state.${name.toUpperCase()}`)
      ?? trOpt(`alert.${name}`)
      ?? (/finish/i.test(name) ? tr("wizard.finished") : human(name || "…"));
  },
  human,
};

export const ALERT_LEVEL = (k) => {
  if (/^(coffee_ready|active_rf_filter|enjoy_product|steam_ready|welcome)$/.test(k)) return "ok";
  if (/^info_|energy_safe|remote_screen|switch_off|ml_oz|program_mode/.test(k)) return "info";
  if (/error|missing|no_beans|fill_water|empty_|insert_|bean_alert/.test(k)) return "bad";
  return "warn";
};
