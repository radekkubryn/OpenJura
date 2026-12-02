// Polish labels for the machine's snake_case identifiers. Anything not
// listed falls back to a humanised form of the identifier.

const ALERTS = {
  insert_tray: "Włóż tackę ociekową",
  fill_water: "Uzupełnij wodę",
  empty_grounds: "Opróżnij pojemnik na fusy",
  empty_tray: "Opróżnij tackę ociekową",
  insert_coffee_bin: "Włóż pojemnik na fusy",
  outlet_missing: "Brak wylewki",
  rear_cover_missing: "Brak tylnej pokrywy",
  milk_alert: "Alert mleka",
  fill_system: "Napełnij system",
  system_filling: "Napełnianie systemu",
  no_beans: "Brak ziaren",
  welcome: "Witaj",
  heating_up: "Nagrzewanie",
  coffee_ready: "Gotowy do parzenia",
  no_milk_sensor: "Brak czujnika mleka",
  milk_sensor_error: "Błąd czujnika mleka",
  milk_sensor_no_signal: "Czujnik mleka bez sygnału",
  please_wait: "Proszę czekać",
  coffee_rinsing: "Płukanie układu kawy",
  ventilation_closed: "Wentylacja zamknięta",
  close_powder_cover: "Zamknij pokrywę kawy mielonej",
  fill_powder: "Wsyp kawę mieloną",
  system_emptying: "Opróżnianie systemu",
  not_enough_powder: "Za mało kawy mielonej",
  remove_water_tank: "Wyjmij zbiornik na wodę",
  press_rinse: "Naciśnij płukanie",
  goodbye: "Do widzenia",
  periphery_alert: "Alert urządzeń peryferyjnych",
  powder_product: "Produkt z kawy mielonej",
  program_mode_status: "Tryb programowania",
  error_status: "Błąd",
  enjoy_product: "Smacznego",
  filter_alert: "Wymień filtr",
  descale_alert: "Wymagane odkamienianie",
  cleaning_alert: "Wymagane czyszczenie",
  cappu_rinse_alert: "Przepłucz układ mleka",
  energy_safe: "Tryb oszczędzania energii",
  active_rf_filter: "Filtr CLARIS aktywny",
  remote_screen: "Ekran zdalny",
  locked_keys: "Panel zablokowany",
  close_tab: "Zamknij klapkę",
  cappu_clean_alert: "Wymagane czyszczenie układu mleka",
  info_cappu_clean_alert: "Wkrótce czyszczenie układu mleka",
  info_coffee_clean_alert: "Wkrótce czyszczenie",
  info_descale_alert: "Wkrótce odkamienianie",
  info_filter_used_up_alert: "Filtr wkrótce do wymiany",
  steam_ready: "Para gotowa",
  switch_off_delay_active: "Opóźnione wyłączenie",
  close_front_cover: "Zamknij przednią pokrywę",
  left_bean_alert: "Brak ziaren (lewy pojemnik)",
  right_bean_alert: "Brak ziaren (prawy pojemnik)",
  empty_grounds_rtc: "Opróżnij pojemnik na fusy",
  ml_oz_status: "Jednostki ml/oz",
};

const STATES = {
  HEATING_UP: "Nagrzewanie",
  STARTUP: "Uruchamianie",
  WAITING: "Czekam",
  PLACE_CUP_FOR_COFFEE: "Podstaw filiżankę",
  COFFEE_BEAN_AMOUNT: "Mielenie ziaren",
  COFFEE_WATER_AMOUNT: "Parzenie kawy",
  COFFEE_NO_ADJUSTMENT: "Parzenie kawy",
  MILK_FOAM_MILK_VOLUME: "Spienianie mleka",
  MILK_FOAM_VOLUME: "Spienianie mleka",
  MILK_FOAM_PAUSE: "Przerwa przed kawą",
  MILK_FOAM_BEAN_AMOUNT: "Mielenie ziaren",
  MILK_FOAM_WATER_VOLUME: "Parzenie kawy",
  MILK_FOAM_NO_ADJUSTMENT: "Spienianie mleka",
  HOTWATER_VOLUME: "Nalewanie wody",
  HOTWATER_TEMPERATURE: "Podgrzewanie wody",
  RINSE_PROCESS: "Płukanie",
  ENJOY: "Smacznego!",
  FILL_WATERTANK: "Uzupełnij wodę",
  EMPTY_GROUNDS: "Opróżnij fusy",
  EMPTY_TRAY: "Opróżnij tackę",
  INSERT_TRAY: "Włóż tackę",
  ADD_BEANS: "Dosyp ziaren",
  ALARM: "Alarm",
  CLEANING_START: "Czyszczenie — start",
  CLEANING_MATERIALS: "Przygotuj tabletkę czyszczącą",
  CLEANING_EMPTY_TRAY: "Opróżnij tackę",
  CLEANING_ADD_TABLET: "Wrzuć tabletkę",
  CLEANING_PROCESS: "Czyszczenie w toku",
  CLEANING_FINISH: "Czyszczenie zakończone",
  DESCALIFY_START: "Odkamienianie — start",
  DESCALIFY_ADD_FLUID: "Dodaj odkamieniacz",
  DESCALIFY_PROCESS: "Odkamienianie w toku",
  DESCALIFY_FINISH: "Odkamienianie zakończone",
  FILTER_RINSE_START: "Wymiana filtra — start",
  FILTER_RINSE_INSERT: "Włóż filtr",
  FILTER_RINSE_PROCESS: "Płukanie filtra",
  FILTER_RINSE_FINISH: "Filtr gotowy",
  CAPPU_CLEAN_START: "Czyszczenie mleka — start",
  CAPPU_CLEAN_ADD_CLEANER: "Dodaj środek do mleka",
  CAPPU_CLEAN_PROCESS: "Czyszczenie układu mleka",
  CAPPU_CLEAN_ADD_WATER: "Dolej wody",
  CAPPU_CLEAN_RINSE_PROCESS: "Płukanie układu mleka",
  CAPPU_CLEAN_FINISH: "Układ mleka czysty",
};

const SETTINGS = {
  hardness: "Twardość wody (°dH)",
  auto_off: "Automatyczne wyłączenie",
  units: "Jednostki",
  language: "Język",
  brewing_mode: "Tryb parzenia",
  quality_assistant: "Quality assistant",
};

const ITEMS = {
  german: "niemiecki", english: "angielski", french: "francuski", italian: "włoski",
  dutch: "holenderski", spanish: "hiszpański", portuguese: "portugalski",
  swedish: "szwedzki", russian: "rosyjski", polish: "polski", esti: "estoński",
  ask: "pytaj", classic: "klasyczny", light: "lekki", sweet: "słodki",
  active: "aktywny", inactive: "nieaktywny",
};

const PROCESSES = {
  cleaning: ["Czyszczenie", "Tabletka czyszcząca, ok. 20 min", "🧼"],
  descale: ["Odkamienianie", "Odkamieniacz, ok. 45 min", "💧"],
  filter_change: ["Wymiana filtra", "Nowy wkład CLARIS", "🔁"],
  cappu_rinse: ["Płukanie mleka", "Szybkie przepłukanie dyszy", "🥛"],
  cappu_clean: ["Czyszczenie mleka", "Środek do układu mleka", "✨"],
};

const PARAMS = {
  coffee_strength: "Moc",
  water_amount: "Ilość wody",
  temperature: "Temperatura",
  milk_foam_amount: "Pianka mleczna",
  milk_amount: "Mleko",
  milk_break: "Przerwa mleko → kawa",
  bypass: "Woda bypass",
};

const TEMPS = { low: "niska", normal: "normalna", high: "wysoka" };
const PRESEL = { lightbrew: "Lightbrew", sweetfoam: "Sweet foam", double: "Podwójna", extra_shot: "Extra shot" };

const human = (s) => String(s).replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export const t = {
  alert: (k) => ALERTS[k] ?? human(k),
  state: (k) => STATES[k] ?? human(String(k).toLowerCase()),
  setting: (k) => SETTINGS[k] ?? human(k),
  item: (k) => ITEMS[k] ?? k,
  process: (k) => PROCESSES[k] ?? [human(k), "", "⚙️"],
  param: (k) => PARAMS[k] ?? human(k),
  temp: (k) => TEMPS[k] ?? k,
  presel: (k) => PRESEL[k] ?? human(k),
  // One step of a maintenance process, as decoded by process-watch.
  step: (s) => {
    const state = s?.progress?.state;
    const name = String(s?.name ?? "");
    if (state && STATES[state]) return STATES[state];
    if (STATES[name.toUpperCase()]) return STATES[name.toUpperCase()];
    if (ALERTS[name]) return ALERTS[name];
    if (/finish/i.test(name)) return "Zakończono";
    return human(name || "…");
  },
  human,
};

export const ALERT_LEVEL = (k) => {
  if (/^(coffee_ready|active_rf_filter|enjoy_product|steam_ready|welcome)$/.test(k)) return "ok";
  if (/^info_|energy_safe|remote_screen|switch_off|ml_oz|program_mode/.test(k)) return "info";
  if (/error|missing|no_beans|fill_water|empty_|insert_|bean_alert/.test(k)) return "bad";
  return "warn";
};
