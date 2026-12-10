"""User-facing server messages: a stable code, its parameters and a Polish text.

The API returns all three (``error``/``message``, ``code``, ``params``). The panel
translates known codes from its own dictionaries (``srv.<code>`` in
``web/js/locales``) and falls back to the Polish text for anything it does not
know. Library errors (jura-connect, mostly English) carry no code and pass through.
"""

from __future__ import annotations

from typing import Any

MESSAGES: dict[str, str] = {
    # request guards
    "lan_only": "Dostęp tylko z sieci lokalnej",
    "bad_host": "Niedozwolony Host",
    "no_app_header": "Brak nagłówka X-Jura-App",
    "unknown_endpoint": "Nieznany endpoint",
    "body_too_large": "Za duże żądanie",
    "expected_object": "Oczekiwano obiektu JSON",
    "not_found": "Nie znaleziono: {detail}",
    "timeout": "Ekspres nie odpowiedział: {detail}",
    "connection": "Błąd połączenia z ekspresem: {detail}",
    # machine connection
    "not_paired": "Ten komputer nie jest jeszcze sparowany z ekspresem. Użyj przycisku „Sparuj ekspres”.",
    "conn_refused": "Ekspres odrzucił połączenie ({state}). Może być potrzebne ponowne parowanie.",
    "connect_failed": "Nie udało się połączyć z ekspresem: {detail}",
    "busy": "Ekspres jest zajęty. Spróbuj za chwilę.",
    "busy_job": "Ekspres jest zajęty ({title}). Spróbuj za chwilę.",
    "busy_pairing": "Trwa parowanie z ekspresem. Spróbuj za chwilę.",
    "unsupported": "{name}: {reason}",
    "no_credentials_store": "Brak magazynu poświadczeń",
    # pairing
    "sim_no_pair": "Symulator nie wymaga parowania.",
    "scan_failed": "Skanowanie sieci nie powiodło się: {detail}",
    "pin_invalid": "PIN może zawierać tylko cyfry i litery (maks. 16 znaków)",
    "pair_confirm": "Parowanie wymaga potwierdzenia (confirm: true)",
    "address_invalid": "Podaj adres IPv4 ekspresu, np. 192.168.1.42",
    "address_not_local": "Ekspres musi być w sieci lokalnej (adres prywatny)",
    "port_invalid": "Nieprawidłowy port",
    "pair_connecting": "Łączę z modułem WiFi ekspresu…",
    "pair_detected": "Rozpoznano ekspres {model} ({ef}). Łączę z modułem WiFi…",
    "pair_cancelled": "Anulowano parowanie.",
    "pair_press_ok": "Naciśnij OK na ekspresie, aby zaakceptować ten komputer.",
    "pair_timeout": "Nikt nie potwierdził parowania na ekspresie w ciągu {seconds} s. Spróbuj ponownie.",
    "pair_connect_failed": "Nie udało się połączyć z ekspresem {address}: {detail}",
    "pair_wrong_pin": "Ekspres odrzucił parowanie: nieprawidłowy lub brakujący PIN.",
    "pair_wrong_hash": "Ekspres odrzucił parowanie (WRONG_HASH). Spróbuj ponownie.",
    "pair_aborted": "Parowanie anulowano na ekspresie.",
    "pair_refused": "Ekspres odrzucił parowanie ({state}).",
    "pair_no_key": "Ekspres przyjął połączenie, ale nie wydał klucza. Spróbuj ponownie.",
    "pair_not_saved": "Sparowano, ale nie zapisano poświadczeń: {detail}",
    "pair_done": "Sparowano! Ten komputer może teraz sterować ekspresem.",
    "pair_trial_done": "Symulacja: parowanie z symulowanym ekspresem udane. Panel dalej używa wbudowanego symulatora.",
    "setup_disabled": "Kreator konfiguracji działa tylko w trybie symulacji.",
    # setup wizard: Bluetooth and WiFi details for a new machine
    "ble_missing": "Panel nie ma obsługi Bluetooth (brak paczki bleak).",
    "ble_off": "Bluetooth na komputerze z panelem jest wyłączony.",
    "ble_denied": "System nie pozwala panelowi używać Bluetooth.",
    "ble_no_adapter": "Komputer z panelem nie ma adaptera Bluetooth.",
    "ble_timeout": "Bluetooth nie odpowiedział. System może czekać na zgodę na Bluetooth.",
    "ble_error": "Błąd Bluetooth: {detail}",
    "prov_unsupported": "Panel nie umie jeszcze przesłać danych WiFi przez Bluetooth. Skonfiguruj WiFi w aplikacji J.O.E.",
    "prov_busy": "Konfiguracja WiFi już trwa.",
    "prov_confirm": "Wysłanie danych WiFi wymaga potwierdzenia (confirm: true)",
    "prov_device_required": "Wybierz ekspres z listy.",
    "prov_device_gone": "Wybranego urządzenia już nie widać. Wyszukaj ponownie.",
    "ssid_invalid": "Nazwa sieci musi mieć od 1 do 32 bajtów.",
    "password_invalid": "Hasło WiFi musi mieć od 8 do 63 znaków (puste tylko dla sieci otwartej).",
    "prov_sending": "Wysyłam dane sieci do modułu przez Bluetooth…",
    "prov_joining": "Moduł łączy się z siecią {ssid}…",
    "prov_discovering": "Szukam ekspresu w sieci…",
    "prov_found": "Ekspres jest w sieci: {address}",
    "prov_not_found": "Ekspres nie pojawił się w sieci. Sprawdź nazwę i hasło sieci i czy to sieć 2,4 GHz.",
    "prov_cancelled": "Przerwano konfigurację WiFi.",
    # brewing
    "brew_via_api": "Parzenie idzie przez /api/brew (podgląd postępu i anulowanie)",
    "brew_confirm": "Parzenie wymaga potwierdzenia (confirm: true)",
    "brew_sending": "Wysyłam przepis do ekspresu…",
    "brew_rejected": (
        "Ekspres odrzucił przepis ({reply}). Nic nie zostało zaparzone — "
        "spróbuj bez opcji Lightbrew/Sweet foam lub z innymi parametrami."
    ),
    "brew_accepted": "Ekspres przyjął zamówienie ({reply})",
    "brew_cancelling": "Przerywam…",
    "brew_cancelled": "Przerwano parzenie (@TG:FF potwierdzone)",
    "brew_cancel_unconfirmed": "Wysłano @TG:FF, ale ekspres nie potwierdził. Sprawdź, czy napój się zatrzymał.",
    "brew_done": "Gotowe — smacznego!",
    "brew_no_enjoy": "Brak potwierdzenia ENJOY w czasie 4 min — sprawdź ekspres.",
    # undo, beans, backups
    "restore_conflict": "Tego nie da się już przywrócić (identyfikator jest zajęty).",
    "beans_grams": "Podaj wagę ziaren od 10 do 5000 g.",
    "beans_factor": "Nieprawidłowa korekta zużycia ziaren.",
    "backup_off": "Kopie zapasowe są wyłączone na tym serwerze.",
    "backup_missing": "Nie ma takiej kopii zapasowej.",
    "backup_confirm": "Przywrócenie kopii wymaga potwierdzenia (confirm: true)",
    # coffees scheduled for later
    "schedule_confirm": "Zaplanowanie kawy wymaga potwierdzenia (confirm: true)",
    "schedule_window": "Wybierz termin od 1 minuty do 30 dni od teraz.",
    "schedule_off": "Planowanie kaw jest wyłączone na tym serwerze.",
    "schedule_gone": "Tego planu już nie ma (kawa mogła się właśnie zaparzyć).",
    "schedule_missed": "Pominięto zaplanowaną kawę {title}: serwer nie działał o tej godzinie albo ekspres był zajęty.",
    "schedule_failed": "Nie udało się zaparzyć zaplanowanej kawy {title}: {detail}",
    # profiles and drinks
    "field_required": "Pole '{field}' jest wymagane",
    "unknown_product": "Nieznany napój: {product}",
    "param_unavailable": "{product}: parametr {kind} nie jest dostępny",
    "unknown_presel": "{product}: nieznane opcje {options}",
    "expected_ids": "Oczekiwano listy 'ids'",
    "duplicate_drink_id": "Powtórzone id kawy w kolejności",
    "import_mode": "Tryb importu: replace albo merge",
    "import_no_profiles": "Plik nie zawiera profili (oczekiwano pola 'profiles')",
    "import_too_many": "Za dużo profili (maks. {max})",
    "import_bad_profile": "Nieprawidłowy wpis profilu",
    "import_bad_drinks": "Profil {name}: nieprawidłowa lista kaw",
    "import_bad_drink": "Nieprawidłowy wpis kawy",
}


def text(code: str, **params: Any) -> str:
    """The Polish text for ``code``; unknown codes fall back to the code itself."""
    template = MESSAGES.get(code, code)
    try:
        return template.format(**params)
    except (KeyError, IndexError, ValueError):
        return template


def coded(cls: type[Exception], code: str, **params: Any) -> Exception:
    """An exception of ``cls`` with the Polish text, carrying ``code`` and ``params`` for the panel."""
    params = {k: str(v) for k, v in params.items()}
    exc = cls(text(code, **params))
    exc.code = code  # type: ignore[attr-defined]
    exc.params = params  # type: ignore[attr-defined]
    return exc


def fields(exc: BaseException) -> dict[str, Any]:
    """``code``/``params`` of a coded exception, for an API error body; empty otherwise."""
    code = getattr(exc, "code", None)
    if not isinstance(code, str) or code not in MESSAGES:
        return {}
    return {"code": code, "params": getattr(exc, "params", {})}
