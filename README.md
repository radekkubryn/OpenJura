# Jura: lokalny panel ekspresu

Lokalna aplikacja webowa do sterowania ekspresem **Jura E8 (ED), profil EF1120** przez moduł
**Smart Connect WiFi** (TCP 51515). Zbudowana na bibliotece
[`jura-connect`](https://pypi.org/project/jura-connect/) (protokół odtworzony z aplikacji J.O.E.).

- **Profile domowników** z własnymi kawami: moc, ilość wody, temperatura, pianka, opcje.
- **Edytor kawy** z podglądem na żywo. Ilustracja SVG zmienia się razem z parametrami.
- **Parzenie z podglądem postępu** (ramki `@TV:`) i przyciskiem „Przerwij” (`@TG:FF`).
- **Szybkie parzenie**: „Powtórz” ostatnią kawę jednym dotknięciem i link do konkretnej kawy (skrót na iPhonie, naklejka NFC).
- **Ostrzeżenia ekspresu wszędzie**: liczba komunikatów na zakładce „Ekspres” i ostrzeżenie w oknie parzenia (np. „Brak ziaren”).
- **Statystyki domowników**: kto ile pije, ulubione kawy, godziny parzenia, ostatnie parzenia.
- **Stan ekspresu**: komunikaty, zużycie do konserwacji, liczniki, statystyki napojów.
- **Konserwacja z kreatorem krok po kroku**: czyszczenie, odkamienianie, filtr, płukanie i czyszczenie układu mleka.
- **Porządek w kawach**: duplikowanie, kopiowanie do innego profilu, zmiana kolejności.
- **Ustawienia**: twardość wody, auto-off, język, jednostki, tryb parzenia, moduł WiFi, kopia zapasowa profili.
- **Wszystkie funkcje API**: konsola z 53 komendami biblioteki, wygenerowana z jej rejestru.

## Jak to wygląda

Zrzuty pochodzą z wbudowanego symulatora (`--simulator`) z profilami testowymi **Radek**, **Gosia** i **Zuzia**.
Te profile są zapisane na stałe w [`data/profiles.simulator.json`](data/profiles.simulator.json),
więc symulator startuje z nimi od razu. Profile prawdziwego ekspresu są osobno, w `data/profiles.json`.
Na prawdziwym ekspresie panel wygląda tak samo. Różnią się tylko komunikaty i liczniki.

### Profile domowników

![Wybór profilu](docs/screenshots/01-profile.jpg)

Panel zaczyna od pytania „Kto dziś pije kawę?”. Każdy domownik ma własny profil z emoji, kolorem
i licznikiem zaparzeń. Wybrany profil przeglądarka zapamiętuje, więc na telefonie wybiera się go raz.

![Moje kawy](docs/screenshots/02-moje-kawy.jpg)

„Moje kawy” to zapisane napoje danej osoby. Na karcie widać ilustrację napoju, jego parametry
(moc, ilość wody, temperatura, pianka), notatkę i liczbę zaparzeń. Kawę parzy się jednym przyciskiem „Parz”.
Nad kawami jest ostatnio parzona kawa z przyciskiem „Powtórz”.

Przycisk „⋯” na karcie otwiera opcje kawy: edycję, duplikat, kopię do innego profilu, przesunięcie
wcześniej albo dalej, link do skrótu i usunięcie. Na komputerze kolejność zmienia się też przeciąganiem kart.

**Link do skrótu** (`#/brew/<profil>/<kawa>`) otwiera panel od razu na potwierdzeniu parzenia tej kawy.
Na iPhonie można z niego zrobić skrót w aplikacji Skróty („Otwórz adresy URL”), a na Androidzie albo iPhonie
zapisać go na naklejce NFC przy ekspresie. Potwierdzenie zostaje, więc sam link niczego nie zaparzy.

### Edytor kawy

![Edytor kawy](docs/screenshots/03-edytor.jpg)

Na górze edytora wybiera się napój z menu ekspresu, a niżej ustawia jego parametry.
Zakresy suwaków pochodzą z profilu ekspresu EF1120.
Ilustracja po lewej zmienia się na żywo razem z suwakami. W napojach mlecznych rosną też warstwy mleka i pianki.
Opcje oznaczone „Eksperymentalne” nie były jeszcze testowane na prawdziwym E8.

### Parzenie

![Potwierdzenie parzenia](docs/screenshots/04-potwierdzenie.jpg)

Każde parzenie wymaga potwierdzenia. Okno pokazuje podsumowanie przepisu i adres ekspresu, do którego trafi polecenie.
Jeśli ekspres zgłasza problem (np. „Brak ziaren”, „Uzupełnij wodę”), okno pokazuje też ostrzeżenie z ostatnio odczytanym stanem.

![Parzenie z postępem](docs/screenshots/05-parzenie.jpg)

W trakcie parzenia panel pokazuje postęp z ramek `@TV:` ekspresu: procent i aktualny krok, np. „Nalewanie wody”.
Ilustracja napełnia się razem z postępem. „Przerwij” wysyła `@TG:FF` i zatrzymuje parzenie.

### Menu ekspresu

![Menu ekspresu](docs/screenshots/06-menu.jpg)

Menu zawiera wszystkie 12 napojów profilu EF1120. Każdy można zaparzyć z ustawieniami domyślnymi
albo dostosować („Dostosuj”) i zapisać do swojego profilu.

### Stan ekspresu

![Stan ekspresu](docs/screenshots/07-machine.jpg)

Ten widok pokazuje komunikaty ekspresu (np. „Brak ziaren”, „Wymagane czyszczenie”) i zużycie przed konserwacją:
czyszczenie, filtr i odkamienianie. Niżej są liczniki i statystyki napojów. „Szybkie akcje” blokują panel
ekspresu, przerywają bieżący krok, restartują moduł WiFi albo usypiają ekspres.

Panel odświeża stan ekspresu w tle (najwyżej co ok. 2 minuty), gdy połączenie z ekspresem i tak jest otwarte,
np. po parzeniu albo odczycie. Sam nie otwiera połączenia, żeby nie zabierać modułu aplikacji J.O.E.
Liczba komunikatów wymagających uwagi
pojawia się na zakładce „Ekspres” (czerwona przy braku wody, ziaren itp., żółta przy konserwacji).

### Statystyki

![Statystyki](docs/screenshots/14-statystyki.jpg)

Statystyki pokazują kawy zaparzone z panelu: ile dziś, w tygodniu, w miesiącu i łącznie, kto ile pije,
ulubione kawy (z emoji osób, które je piją), godziny parzenia i ostatnie parzenia z wynikiem
(gotowe, przerwane, błąd). Zakres to 7 dni, 30 dni albo cała historia.
Historia zapisuje się w `data/history.jsonl` (symulator: `data/history.simulator.jsonl`) i nie trafia do gita.
Zrzut pokazuje przykładową historię wygenerowaną dla symulatora.

### Konserwacja

![Konserwacja](docs/screenshots/08-care.jpg)

Stąd uruchamia się zdalnie czyszczenie, odkamienianie, wymianę filtra oraz płukanie i czyszczenie układu mleka.
Proces, o który prosi ekspres, jest wyróżniony.
Każdy proces wymaga potwierdzenia, bo trzeba przy nim podejść do ekspresu (tabletka, odkamieniacz, woda).

<img src="docs/screenshots/17-mobile-kreator.jpg" alt="Kreator konserwacji" width="300">

Po starcie procesu panel otwiera kreator. Pokazuje bieżący krok („Opróżnij tackę”, „Wrzuć tabletkę”),
listę kroków za nami i przycisk „Zrobione, dalej”, gdy ekspres czeka na potwierdzenie.
Zamknięcie okna nie przerywa procesu, a „Śledź trwający proces” wraca do niego później.
Kreator jest **eksperymentalny**: kroki procesów odtworzono z aplikacji J.O.E. i sprawdzono tylko na symulatorze.

### Ustawienia

![Ustawienia](docs/screenshots/09-settings.jpg)

Ustawienia ekspresu to twardość wody, auto-off, język, jednostki, tryb parzenia i moduł WiFi.
Zapis każdej zmiany wymaga potwierdzenia. Tu jest też ponowne parowanie, np. po zmianie IP.

Na dole jest **kopia zapasowa profili**: „Pobierz kopię” zapisuje profile i kawy do pliku JSON,
a „Wczytaj kopię” dodaje profile z pliku do obecnych albo zastępuje wszystkie (po potwierdzeniu).
Kopia działa także bez sparowanego ekspresu.

### Wszystkie funkcje API

![Wszystkie funkcje](docs/screenshots/10-advanced.jpg)

Konsola zawiera wszystkie 53 komendy biblioteki `jura-connect`, z wyszukiwarką i opisami.
Komendy tylko do odczytu działają od razu. Komendy, które coś zmieniają, są oznaczone ⚠️ i wymagają potwierdzenia.

### Parowanie z panelu

![Parowanie](docs/screenshots/11-parowanie.jpg)

Bez parowania panel prowadzi przez nie krok po kroku. „Szukaj w sieci” znajduje ekspres sam,
a potem wystarczy kliknąć „Paruj” i nacisnąć OK na ekspresie.

### Telefon

<img src="docs/screenshots/13-mobile-profile.jpg" alt="Wybór profilu na telefonie" width="240"> <img src="docs/screenshots/12-mobile.jpg" alt="Moje kawy na telefonie" width="240"> <img src="docs/screenshots/16-mobile-opcje-kawy.jpg" alt="Opcje kawy na telefonie" width="240"> <img src="docs/screenshots/15-mobile-statystyki.jpg" alt="Statystyki na telefonie" width="240">

Na telefonie i tablecie zakładki są w pasku przypiętym do dołu ekranu: Moje kawy, Menu, Ekspres, Statystyki
i „Więcej” (Konserwacja, Ustawienia, Wszystkie funkcje). Górny pasek ma jeden wiersz.
Wybór profilu mieści się na jednym ekranie: mniejsza animowana kawa stoi obok nagłówka,
a kafelki wszystkich domowników są widoczne bez przewijania. W „Moich kawach” nagłówek profilu ma jeden wiersz,
a kawy są mniejszymi kartami, po dwie w rzędzie. Opcje kawy („⋯”) wysuwają się od dołu ekranu.

Układ dopasowuje się do ekranu telefonu, więc kawę można zaparzyć z kanapy.
Wystarczy otworzyć adres z sekcji [Uruchomienie](#uruchomienie) w przeglądarce telefonu w tej samej sieci WiFi.
Panel można dodać do ekranu początkowego: w Safari albo Chrome na iPhonie „Udostępnij” → „Do ekranu początkowego”,
w Chrome na Androidzie „Dodaj do ekranu głównego”. Skrót ma ikonę z filiżanką z logo, a przy otwarciu
panel pokazuje krótką animację parującej filiżanki. Jeśli skrót był dodany wcześniej, usuń go i dodaj ponownie,
bo telefon zapamiętuje starą ikonę.

## Uruchomienie

Wystarczy Python ≥ 3.11. Resztę launcher zrobi sam na **macOS, Linuksie i Windows**.

**macOS / Linux**

```bash
./run.sh                       # prawdziwy ekspres (poświadczenia „JuraE8” z jura-connect)
./run.sh --simulator           # symulator: nic nie trafia do ekspresu, idealny do zabawy
./run.sh pair 192.168.68.113   # ponowne parowanie (trzeba nacisnąć OK na ekspresie)
```

**Windows** (CMD, PowerShell albo dwuklik na `run.bat`)

```bat
run.bat
run.bat --simulator
run.bat pair 192.168.68.113
```

Na każdym systemie można też uruchomić launcher bezpośrednio: `python run.py --simulator`.

#### Co robi launcher (`run.py`)

1. Rozpoznaje system (macOS, Linux, Windows) i architekturę, i wypisuje je na starcie.
2. Szuka Pythona ≥ 3.11: najpierw tego, którym go uruchomiono, potem `py -3.14` … `py -3.11` na Windows,
   `python3.14` … `python3.11` na Linuksie, a na macOS także w Homebrew (`/opt/homebrew`, `/usr/local`) i w instalatorze z python.org.
3. Tworzy `.venv` z układem właściwym dla systemu (`.venv/bin` albo `.venv\Scripts`).
   Jeśli `.venv` jest uszkodzone albo skopiowane z innego systemu, tworzy je od nowa.
4. Instaluje paczki z `requirements.txt`. Przy zmianie tego pliku instaluje je ponownie (pamięta skrót pliku).
5. Uruchamia serwer z UTF-8 na konsoli, więc polskie znaki i ☕ nie wywracają go na Windows.

Launcher nie instaluje sam Pythona ani pakietów systemowych. Jeśli czegoś brakuje, podaje gotowe polecenie dla danego systemu:

| System | Brak Pythona 3.11+ | Uwagi |
|---|---|---|
| macOS | `brew install python@3.13` | Systemowy `python3` (3.9) wystarczy do uruchomienia launchera, który sam znajdzie nowszego Pythona. |
| Linux (Debian/Ubuntu) | `sudo apt install python3 python3-venv` | Bez `python3.X-venv` nie da się utworzyć `.venv`. Launcher wykrywa to i podaje dokładną nazwę pakietu. |
| Linux (Fedora/Arch/openSUSE) | `dnf` / `pacman` / `zypper` | Menedżer pakietów rozpoznawany z `/etc/os-release`. |
| Windows | `winget install -e --id Python.Python.3.13` | Albo instalator z python.org z opcją „py launcher”. `run.bat` omija atrapę `python` ze Sklepu Microsoft. |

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

Na Windows te same opcje podaje się do `run.bat`, np. `run.bat --simulator --port 9000`.

Przy pierwszym starcie system może zapytać o połączenia przychodzące. Zgoda jest potrzebna, żeby panel otwierał się z telefonu:

- **macOS**: okno „Czy aplikacja Python ma przyjmować połączenia przychodzące?”. Kliknij „Zezwól”.
- **Windows**: Zapora Windows Defender pyta o dostęp dla Pythona. Zaznacz **sieci prywatne** i kliknij „Zezwól”.
  Sieć domowa musi mieć w Windows profil „Prywatna”, a nie „Publiczna”.
- **Linux**: jeśli działa `ufw` albo `firewalld`, otwórz port, np. `sudo ufw allow 8765/tcp`.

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
run.py               launcher: wykrywa system, tworzy .venv, instaluje paczki, startuje serwer
run.sh / run.bat     nakładki uruchamiające run.py na macOS/Linux i Windows
docs/screenshots/    zrzuty ekranu do README (symulator)
web/                 SPA bez frameworka i bez CDN (działa offline)
  icons/             ikona panelu (icon.svg) i jej wersje PNG dla iPhone'a, Androida i przeglądarki
  js/app.js          widoki, edytor, parzenie, statystyki, kreator konserwacji, konsola komend
  js/drinks.js       parametryczne ilustracje SVG 12 napojów EF1120
  js/i18n.js         polskie nazwy alertów, stanów i ustawień
server/
  app.py             serwer HTTP (stdlib), API JSON, statyczne pliki
  gateway.py         JEDNO połączenie z modułem, kolejka, zadania parzenia
  profiles.py        profile + kawy w data/profiles.json (zapis atomowy), kolejność, kopia zapasowa
  history.py         historia parzeń w data/history.jsonl (jedna linia JSON na parzenie)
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
  Wyjątek: w kreatorze konserwacji „Zrobione, dalej” potwierdza krok bez osobnego okna, bo to odpowiedź
  na prośbę ekspresu w procesie, który już zatwierdzono. Pominięcie kroku („Następny krok”, „Pomiń krok
  quality assistant”) wymaga potwierdzenia.
- Przepis jest budowany i walidowany lokalnie, zanim cokolwiek trafi do ekspresu.
  Odpowiedź `@tp:00` (ekspres odrzucił przepis) kończy zadanie błędem i niczego nie parzy.

## Co jest sprawdzone, a co eksperymentalne

| Obszar | Status |
|---|---|
| Odczyt stanu, liczników, statystyk, ustawień | ✅ sprawdzone na Twoim E8 |
| Parzenie bez opcji dodatkowych | ✅ sprawdzone w bibliotece na S8/E6 · na E8 jeszcze nie uruchamiane |
| Opcje Lightbrew / Sweet foam | ⚠️ **eksperymentalne**: E8 używa 17-bajtowego przepisu, którego nie testowano na sprzęcie; symulator go odrzuca |
| Parametr „przerwa mleko → kawa” | ⚠️ eksperymentalny (oznaczony w edytorze) |
| Interaktywne kroki procesów (kreator konserwacji), PMode, timer, języki | ⚠️ eksperymentalne, testowane tylko na symulatorze |
| Parowanie z panelu (przycisk „Sparuj ekspres”) | ⚠️ testowane tylko na symulatorze |
| `language-download` | ❌ celowo niedostępne w panelu (wymaga pliku S-record) |
| Aktualizacja firmware modułu (OTA) | ❌ pominięta, bo grozi trwałym uszkodzeniem modułu |

## Testy

Aplikacja była testowana end-to-end w headless Chrome na wbudowanym symulatorze:
profile, edytor, zapis, parzenie (sukces, odrzucenie przepisu, anulowanie), komendy niszczące
z potwierdzeniem i widok mobilny 390 px.
Parowanie z panelu przetestowano na symulatorze: start bez poświadczeń, sparowanie, anulowanie,
restart z zapisanymi poświadczeniami. Układ sprawdzono pod kątem przepełnień przy 1440, 1180, 1000, 820, 390 i 360 px. Na prawdziwym ekspresie wykonano **wyłącznie odczyty**.

Dolny pasek, statystyki, kreator konserwacji, link do kawy, duplikowanie, kolejność i import kopii sprawdzono
na symulatorze w Chrome przy 1280, 1024, 820, 390, 375 i 360 px, także w trybie bez parowania.

Launcher (`run.py`) sprawdzono na macOS: start bez `.venv`, ponowna instalacja po zmianie `requirements.txt`,
odbudowa uszkodzonego `.venv` i start ze starszego Pythona 3.9 (launcher sam znalazł 3.14).
Serwer uruchomiono z konsolą w kodowaniu `cp1252`, takim jak na Windows. Wcześniej wywracał się na znaku ☕, teraz startuje poprawnie.
Ścieżki dla Linuksa i Windows (`run.bat`, `.venv\Scripts`, `py -3.x`, adresy przez `getaddrinfo`) są napisane według dokumentacji,
ale **nie były jeszcze uruchomione na tych systemach**.
