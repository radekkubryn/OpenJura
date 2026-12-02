# Jura: lokalny panel ekspresu

Lokalna aplikacja webowa do sterowania ekspresem **Jura E8 (ED), profil EF1120** przez moduł
**Smart Connect WiFi** (TCP 51515). Zbudowana na bibliotece
[`jura-connect`](https://pypi.org/project/jura-connect/) (protokół odtworzony z aplikacji J.O.E.).

- **Profile domowników** z własnymi kawami: moc, ilość wody, temperatura, pianka, opcje.
- **Edytor kawy** z podglądem na żywo. Ilustracja SVG zmienia się razem z parametrami.
- **Parzenie z podglądem postępu** (ramki `@TV:`) i przyciskiem „Przerwij” (`@TG:FF`).
- **Stan ekspresu**: komunikaty, zużycie do konserwacji, liczniki, statystyki napojów.
- **Konserwacja**: czyszczenie, odkamienianie, filtr, płukanie i czyszczenie układu mleka.
- **Ustawienia**: twardość wody, auto-off, język, jednostki, tryb parzenia, moduł WiFi.
- **Wszystkie funkcje API**: konsola z 53 komendami biblioteki, wygenerowana z jej rejestru.

## Uruchomienie

```bash
./run.sh                 # prawdziwy ekspres (poświadczenia „JuraE8” z jura-connect)
./run.sh --simulator     # symulator: nic nie trafia do ekspresu, idealny do zabawy
./run.sh pair 192.168.68.113   # ponowne parowanie (trzeba nacisnąć OK na ekspresie)
```

Pierwsze uruchomienie tworzy `.venv`, do czego potrzebny jest Python ≥ 3.11.

Serwer nasłuchuje na wszystkich interfejsach komputera. Po starcie wypisuje port i adresy, pod którymi panel jest dostępny:

```
☕  Jura panel (ekspres 192.168.68.113)
   Port: 8765
   Na tym komputerze: http://localhost:8765
   Z innych urządzeń w tej samej sieci:
     http://192.168.68.112:8765   (en0)
```

Adresy są wykrywane przy każdym starcie, więc panel działa w każdej sieci bez zmian w kodzie.
Opcje:

- `./run.sh --port 9000` zmienia port.
- `./run.sh --host 127.0.0.1` ogranicza dostęp do tego komputera.
- `./run.sh --host 192.168.68.112` nasłuchuje tylko na jednym interfejsie.

Przy pierwszym starcie macOS może zapytać, czy Python ma przyjmować połączenia przychodzące. Zgoda jest potrzebna, żeby panel otwierał się z telefonu.

### Pierwsze uruchomienie na innym komputerze

Jeśli na tym komputerze nie ma jeszcze parowania (brak wpisu `JuraE8` w `credentials.json`
jura-connect), serwer startuje w trybie **niesparowanym** i panel pokazuje przycisk **„Sparuj ekspres”**:

1. Kliknij „Sparuj ekspres” (baner, pasek boczny albo dowolny widok wymagający ekspresu).
2. „Szukaj w sieci” znajdzie ekspres przez rozgłoszenie UDP, to samo, którego używa J.O.E. Możesz też wpisać adres IP ręcznie.
3. Kliknij „Paruj” i w ciągu 120 s naciśnij **OK** na wyświetlaczu ekspresu.

Poświadczenia zapisują się w tym samym `credentials.json` co przy `jura-connect pair` (z uprawnieniami 0600),
a panel przełącza się na ekspres bez restartu. Każdy komputer dostaje własny `conn_id`.
Profile i kawy można ustawiać przed sparowaniem, ale parzenie, stan i ustawienia wymagają parowania.
Ponowne parowanie, np. po zmianie IP albo przy błędzie `WRONG_HASH`, jest w **Ustawieniach → Parowanie**.

Opcje: `--port 8765`, `--machine JuraE8`, `--store <credentials.json>`, `--data <katalog>`.

## Architektura

```
web/                 SPA bez frameworka i bez CDN (działa offline)
  js/app.js          widoki, edytor, parzenie, konsola komend
  js/drinks.js       parametryczne ilustracje SVG 12 napojów EF1120
  js/i18n.js         polskie nazwy alertów, stanów i ustawień
server/
  app.py             serwer HTTP (stdlib), API JSON, statyczne pliki
  gateway.py         JEDNO połączenie z modułem, kolejka, zadania parzenia
  profiles.py        profile + kawy w data/profiles.json (zapis atomowy)
```

**Dlaczego „gateway”:** moduł Smart Connect przyjmuje tylko jedno połączenie i zrywa szybkie,
kolejne połączenia (`Connection reset by peer`). Serwer trzyma więc jedno połączenie, szereguje
komendy i rozłącza się po 20 s bezczynności, żeby aplikacja J.O.E. w telefonie też mogła się
połączyć. W trakcie parzenia inne komendy dostają `409` (ekspres zajęty).

## Bezpieczeństwo

- Serwer domyślnie nasłuchuje na wszystkich interfejsach (`--host 127.0.0.1` ogranicza go do tego komputera).
  **Nie ma logowania:** każdy w tej samej sieci WiFi może otworzyć panel i parzyć kawę.
  Używaj go w zaufanej sieci domowej, a w publicznej uruchamiaj z `--host 127.0.0.1`.
- Obsługiwani są tylko klienci z adresów lokalnych: loopback, prywatne IPv4 (10/8, 172.16/12, 192.168/16) i link-local.
  Adresy VPN i CGNAT (100.64/10) oraz publiczne dostają `403`.
- Nagłówek `Host` musi być `localhost`, adresem IP albo nazwą tego komputera (`nazwa.local`).
  Chroni to przed DNS rebinding.
- Każde żądanie zmieniające stan wymaga nagłówka `X-Jura-App: 1`.
  Inne strony nie mogą go wysłać bez preflightu CORS, na który serwer nie odpowiada. Chroni to przed CSRF.
- `auth_hash` z parowania nigdy nie trafia do przeglądarki.
- Parowanie z panelu przyjmuje tylko prywatne adresy IPv4 i wymaga `confirm: true`.
- Komendy, które coś zmieniają (parzenie, konserwacja, zapis ustawień, WiFi), wymagają
  potwierdzenia w oknie z ostrzeżeniem biblioteki. Serwer przyjmuje je tylko z `confirm: true`.
- Przepis jest budowany i walidowany lokalnie, zanim cokolwiek trafi do ekspresu.
  Odpowiedź `@tp:00` (ekspres odrzucił przepis) kończy zadanie błędem i niczego nie parzy.

## Co jest sprawdzone, a co eksperymentalne

| Obszar | Status |
|---|---|
| Odczyt stanu, liczników, statystyk, ustawień | ✅ sprawdzone na Twoim E8 |
| Parzenie bez opcji dodatkowych | ✅ sprawdzone w bibliotece na S8/E6 · na E8 jeszcze nie uruchamiane |
| Opcje Lightbrew / Sweet foam | ⚠️ **eksperymentalne**: E8 używa 17-bajtowego przepisu, którego nie testowano na sprzęcie; symulator go odrzuca |
| Parametr „przerwa mleko → kawa” | ⚠️ eksperymentalny (oznaczony w edytorze) |
| Interaktywne kroki procesów, PMode, timer, języki | ⚠️ eksperymentalne, testowane tylko na symulatorze |
| Parowanie z panelu (przycisk „Sparuj ekspres”) | ⚠️ testowane tylko na symulatorze |
| `language-download` | ❌ celowo niedostępne w panelu (wymaga pliku S-record) |
| Aktualizacja firmware modułu (OTA) | ❌ pominięta, bo grozi trwałym uszkodzeniem modułu |

## Testy

Aplikacja była testowana end-to-end w headless Chrome na wbudowanym symulatorze:
profile, edytor, zapis, parzenie (sukces, odrzucenie przepisu, anulowanie), komendy niszczące
z potwierdzeniem i widok mobilny 390 px.
Parowanie z panelu przetestowano na symulatorze: start bez poświadczeń, sparowanie, anulowanie,
restart z zapisanymi poświadczeniami. Układ sprawdzono pod kątem przepełnień przy 1440, 1180, 1000, 820, 390 i 360 px. Na prawdziwym ekspresie wykonano **wyłącznie odczyty**.
