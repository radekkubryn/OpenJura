# OpenJura ☕ Lokalny panel do ekspresów JURA

Aplikacja webowa, która działa w domowej sieci i steruje ekspresami JURA z modułem **WiFi Connect V2** (TCP 51515).
Działa w każdej przeglądarce, na telefonie i na komputerze, bez konta i bez chmury.
Zbudowana na bibliotece [`jura-connect`](https://pypi.org/project/jura-connect/), której protokół odtworzono
z aplikacji J.O.E.

🇵🇱 Polski · 🇬🇧 [English version](README.md)

> [!NOTE]
> OpenJura to niezależny projekt hobbystyczny. Nie jest tworzony, popierany ani wspierany przez JURA.
> „JURA” i „J.O.E.” to nazwy firmy JURA. Przetestowano na ekspresie **JURA E8 (ED)**; pozostałe ekspresy
> z WiFi Connect V2 korzystają z profili z biblioteki ([lista](#-obsługiwane-ekspresy)).

## Spis treści

- [OpenJura a J.O.E.](#-openjura-a-joe)
- [Szybki start](#-szybki-start)
- [Funkcje](#-funkcje)
- [Obsługiwane ekspresy](#-obsługiwane-ekspresy)
- [Architektura](#-architektura)
- [Bezpieczeństwo](#-bezpieczeństwo)
- [Co jest sprawdzone](#-co-jest-sprawdzone)

## 🆚 OpenJura a J.O.E.

J.O.E. to oficjalna aplikacja JURA na telefon. OpenJura jej nie zastępuje: ekspres nadal konfiguruje się
i aktualizuje w J.O.E., a obu można używać na zmianę (panel zwalnia moduł WiFi po 20 s bezczynności).
Kolumna J.O.E. zawiera tylko to, co podaje opis aplikacji w App Store. „Brak w opisie” znaczy, że opis o tym
nie wspomina, **a nie**, że aplikacja tego nie umie.

| | OpenJura | J.O.E. |
|---|---|---|
| **Gdzie działa** | 🌐 dowolna przeglądarka w domowej sieci (iPhone, Android, komputer); serwer działa na komputerze w domu | 📱 natywna aplikacja iOS i Android |
| **Konto / chmura** | 🚫 brak, wszystkie dane zostają na Twoim komputerze | 👤 konto J.O.E. do rozszerzonego Cockpitu |
| **Ekspresy** | tylko WiFi Connect V2; przetestowane na E8 (ED) | ✅ Smart Connect (Bluetooth) i WiFi Connect |
| **Konfiguracja ekspresu, sklep, instrukcje i filmy** | ➖ zostają w J.O.E. (aktualizacji firmware modułu celowo nie ma) | ✅ |
| **Ustawienia napoju** (moc, woda, temperatura, pianka) | ✅ z ilustracją napoju na żywo | ✅ |
| **Ulubione / zapisane kawy** | ✅ | ✅ |
| **Zamówienie grupowe / dla gości** | ✅ | ✅ |
| **Statystyki i stan konserwacji** | ✅ | ✅ Cockpit |
| **Przypomnienia o konserwacji** | ✅ w panelu: licznik na zakładce i żetony (bez powiadomień push) | ✅ powiadomienia push |
| **Siri / Apple Watch** | ➖ link do każdej kawy na skrót w iPhonie albo naklejkę NFC | ✅ |
| **Profile domowników** z własnymi kawami i statystykami | ✅ | brak w opisie |
| **„Zwykle o tej porze”** | ✅ | brak w opisie |
| **Kawa na później** | ✅ do 30 dni naprzód, z odwołaniem, parzy serwer panelu | timer ekspresu do 16 h (komenda `coffee-timer` pochodzi z J.O.E.) |
| **Prognoza konserwacji** („czyszczenie za ok. 4 dni”) | ✅ szacunek | brak w opisie |
| **Zapas ziaren** („ziaren na ok. 5 dni”) | ✅ szacunek | brak w opisie |
| **Dziennik komunikatów** („Brak ziaren”, „Opróżnij tackę”) | ✅ | brak w opisie |
| **Sygnał „Kawa gotowa”** (dźwięk, wibracja) | ✅ | brak w opisie |
| **Eksport historii do CSV**, codzienne kopie zapasowe | ✅ | brak w opisie |
| **Wszystkie 53 komendy biblioteki** w konsoli | ✅ | brak w opisie |
| **Języki panelu** | 🇵🇱 🇬🇧 🇩🇪 | brak w opisie |
| **Kod źródłowy** | 📖 w tym repozytorium | nieopublikowany |

Źródło kolumny J.O.E.: [J.O.E. w App Store](https://apps.apple.com/us/app/joe-r/id1364370646) i opis aplikacji
JURA, stan na grudzień 2026.

## 🚀 Szybki start

Potrzebny jest **Python ≥ 3.11**. Resztę launcher zrobi sam na **macOS, Linuksie i Windows**: utworzy `.venv`,
zainstaluje paczki i uruchomi serwer. Serwer może działać na dowolnym komputerze w domowej sieci:
PC, Macu albo Raspberry Pi.

**1. Uruchom panel**

```bash
# macOS / Linux
./run.sh                       # prawdziwy ekspres (poświadczenia „JuraE8” z jura-connect)
./run.sh --simulator           # wbudowany symulator: nic nie trafia do ekspresu, idealny na początek
./run.sh pair 192.168.68.113   # ponowne parowanie (trzeba nacisnąć OK na ekspresie)
```

```bat
:: Windows (CMD, PowerShell albo dwuklik na run.bat)
run.bat
run.bat --simulator
```

Na każdym systemie działa też `python run.py --simulator`.

**2. Otwórz go.** Po starcie serwer wypisuje adresy:

```
☕  Jura panel (ekspres 192.168.68.113)
   Port: 8765
   Na tym komputerze: http://localhost:8765
   Z innych urządzeń w tej samej sieci:
     http://192.168.68.112:8765   (en0)
```

Drugi adres otwórz na telefonie (ta sama sieć WiFi). Ikonę aplikacji dodasz przez „Udostępnij” → „Do ekranu
początkowego” na iPhonie albo „Dodaj do ekranu głównego” w Chrome na Androidzie.

**3. Sparuj ekspres** (raz na każdym komputerze):

1. Dotknij **„Sparuj ekspres”** (baner albo dowolny widok wymagający ekspresu).
2. **„Szukaj w sieci”** znajdzie ekspres tym samym rozgłoszeniem UDP, którego używa J.O.E. Możesz też wpisać adres IP.
3. Dotknij **„Paruj”** i w ciągu 120 s naciśnij **OK** na wyświetlaczu ekspresu.

Poświadczenia zapisują się w `credentials.json` biblioteki jura-connect (uprawnienia 0600), a panel przełącza się
na ekspres bez restartu. Ponowne parowanie, np. po zmianie IP albo przy błędzie `WRONG_HASH`, jest
w **Ustawieniach → Parowanie**. Profile i kawy można ustawiać przed parowaniem; parzenie, stan i ustawienia go wymagają.

<details>
<summary><b>Opcje, zapora i co robi launcher</b></summary>

**Opcje**

| Opcja | Działanie |
|---|---|
| `--port 9000` | zmienia port (domyślnie 8765) |
| `--host 127.0.0.1` | ogranicza dostęp do tego komputera |
| `--host 192.168.68.112` | nasłuchuje tylko na jednym interfejsie |
| `--simulator` | wbudowany symulator ekspresu |
| `--simulate-setup [ok\|no-bluetooth\|join-fail]` | symulowany moduł WiFi w kreatorze konfiguracji |
| `--machine JuraE8` | nazwa wpisu w `credentials.json` |
| `--machine-type EF1120` | profil ekspresu (symulator i nowe parowanie) |
| `--store <credentials.json>` | ścieżka do poświadczeń jura-connect |
| `--data <katalog>` | katalog na profile, historię i pozostałe pliki danych |

Na Windows te same opcje podaje się do `run.bat`, np. `run.bat --simulator --port 9000`.

**Zapora.** Przy pierwszym starcie system może zapytać o połączenia przychodzące. Zgoda jest potrzebna, żeby panel
otwierał się z telefonu:

- **macOS**: „Czy aplikacja Python ma przyjmować połączenia przychodzące?” → „Zezwól”.
- **Windows**: Zapora Windows Defender pyta o Pythona. Zaznacz **sieci prywatne** → „Zezwól”.
  Sieć domowa musi mieć profil „Prywatna”, a nie „Publiczna”.
- **Linux**: jeśli działa `ufw` albo `firewalld`, otwórz port, np. `sudo ufw allow 8765/tcp`.

**Co robi launcher (`run.py`)**

1. Rozpoznaje system i architekturę i wypisuje je na starcie.
2. Szuka Pythona ≥ 3.11: najpierw tego, którym go uruchomiono, potem `py -3.14` … `py -3.11` na Windows,
   `python3.14` … `python3.11` na Linuksie, a na macOS także w Homebrew (`/opt/homebrew`, `/usr/local`) i w instalatorze z python.org.
3. Tworzy `.venv` z układem właściwym dla systemu (`.venv/bin` albo `.venv\Scripts`); uszkodzone `.venv` albo
   skopiowane z innego systemu tworzy od nowa.
4. Instaluje `requirements.txt`, ponownie przy każdej zmianie pliku. Potem, osobno, opcjonalną obsługę Bluetooth
   z `requirements-ble.txt` (`bleak`). Gdy ta instalacja się nie uda, panel startuje bez Bluetooth, a launcher
   spróbuje ponownie po 24 h albo po zmianie pliku.
5. Uruchamia serwer z UTF-8 na konsoli, więc polskie znaki i ☕ nie wywracają go na Windows.

Launcher nie instaluje sam Pythona ani pakietów systemowych. Jeśli czegoś brakuje, podaje polecenie:

| System | Brak Pythona 3.11+ | Uwagi |
|---|---|---|
| macOS | `brew install python@3.13` | Systemowy `python3` (3.9) uruchomi launcher, który sam znajdzie nowszego Pythona. |
| Linux (Debian/Ubuntu) | `sudo apt install python3 python3-venv` | Bez `python3.X-venv` nie powstanie `.venv`; launcher poda dokładną nazwę pakietu. |
| Linux (Fedora/Arch/openSUSE) | `dnf` / `pacman` / `zypper` | Menedżer pakietów rozpoznawany z `/etc/os-release`. |
| Windows | `winget install -e --id Python.Python.3.13` | Albo instalator z python.org z „py launcher”. `run.bat` omija atrapę `python` ze Sklepu Microsoft. |

</details>

## ✨ Funkcje

Zrzuty pochodzą z wbudowanego symulatora (`--simulator`) z profilami testowymi **Radek**, **Gosia** i **Zuzia**
oraz przykładową historią parzeń. Panel jest aplikacją na telefon: na komputerze pokazuje ten sam układ jako jedną
kolumnę o szerokości telefonu. Napis „SYMULATOR” w nagłówku i przełącznik sparowania w Ustawieniach są tylko
w trybie symulacji.

### 👥 Profile i kawy

<table>
<tr>
<td><img src="docs/screenshots/01-profile.jpg" alt="Wybór profilu" width="240"></td>
<td><img src="docs/screenshots/02-moje-kawy.jpg" alt="Moje kawy" width="240"></td>
<td><img src="docs/screenshots/16-mobile-opcje-kawy.jpg" alt="Opcje kawy" width="240"></td>
</tr>
</table>

- **Kto dziś pije kawę?** Każdy domownik ma profil z emoji, kolorem i licznikiem zaparzeń. Przeglądarka zapamiętuje
  wybór, więc na telefonie wybiera się go raz. Dotknięcie imienia w nagłówku otwiera „Edytuj profil” i „Zmień profil”.
- **Moje kawy** to zapisane napoje danej osoby: ilustracja, nazwa, liczba zaparzeń i skrót parametrów.
  Kawę parzy się jednym przyciskiem **„Parz”**. Przełącznik na górze prowadzi do **menu ekspresu**.
- **Zwykle o tej porze** 🕗: jeśli ktoś w ostatnich 30 dniach pił tę samą kawę co najmniej 3 razy w oknie
  ±90 minut od obecnej godziny, panel podsuwa ją na górze. W przeciwnym razie na górze jest ostatnia kawa z **„Powtórz”**.
- **Menu „⋯”**: dodaj do zamówienia, edytuj, duplikuj, kopiuj do innego profilu, przesuń wcześniej albo dalej,
  link do skrótu, zaplanuj na później, usuń.
- **Link do skrótu** (`#/brew/<profil>/<kawa>`) otwiera potwierdzenie parzenia tej kawy. Można z niego zrobić skrót
  w aplikacji Skróty na iPhonie („Otwórz adresy URL”) albo zapisać go na naklejce NFC przy ekspresie.
  Potwierdzenie zostaje, więc sam link niczego nie zaparzy.
- **Cofnij** ↩️: usuniętą kawę albo profil można przywrócić przez 6 s z powiadomienia, w tym samym miejscu
  i z licznikami.

### ☕ Edytor, menu i parzenie

<table>
<tr>
<td><img src="docs/screenshots/03-edytor.jpg" alt="Edytor kawy" width="240"></td>
<td><img src="docs/screenshots/04-potwierdzenie.jpg" alt="Potwierdzenie parzenia" width="240"></td>
<td><img src="docs/screenshots/05-parzenie.jpg" alt="Parzenie" width="240"></td>
</tr>
<tr>
<td><img src="docs/screenshots/06-menu.jpg" alt="Menu ekspresu" width="240"></td>
<td><img src="docs/screenshots/34-cofnij.jpg" alt="Cofnij usunięcie" width="240"></td>
<td></td>
</tr>
</table>

- **Edytor** z podglądem na żywo: wybierasz napój z menu ekspresu, a potem moc (dziesięć pasków), ilość wody,
  temperaturę, piankę i opcje. Ilustracja SVG zmienia się razem z parametrami. Zakresy pochodzą z profilu ekspresu
  (na zrzutach E8, EF1120). Lightbrew, Sweet foam i przerwa mleko → kawa działają.
- **Menu ekspresu**: wszystkie napoje Twojego ekspresu (12 na E8). Każdy można zaparzyć z ustawieniami domyślnymi
  albo **„Dostosuj”** i zapisać do swojego profilu.
- **Potwierdzenie** 🛡️: każde parzenie go wymaga. Panel pokazuje przepis, ekspres, do którego trafi polecenie,
  i ostrzeżenia, np. „Brak ziaren”. „Parz teraz” jest nieaktywne, dopóki nie zaznaczysz „Rozumiem i potwierdzam”.
- **Parzenie z postępem** z ramek `@TV:` ekspresu: procent i bieżący krok. **„Przerwij”** wysyła `@TG:FF`.
- **Kawa gotowa** 🔔: krótki dźwięk, wibracja (tylko Android) i „☕ Gotowe” w tytule karty po zaparzeniu.
  Włączane osobno na każdym urządzeniu w Ustawieniach.

### 🗓️ Kawa na później i zamówienie dla gości

<table>
<tr>
<td><img src="docs/screenshots/28-kawa-na-pozniej.jpg" alt="Kawa na później" width="240"></td>
<td><img src="docs/screenshots/29-zamowienie.jpg" alt="Zamówienie dla gości" width="240"></td>
</tr>
</table>

- **Kawa na później**: wybierz dzień i godzinę (od 1 minuty do 30 dni naprzód; skróty „za 30 min”, „za 1 h”,
  „jutro 7:00”), a serwer panelu sam zaparzy kawę o tej porze zwykłym poleceniem parzenia, także z Lightbrew
  i Sweet foam. Plany widać jako baner na Moje kawy na każdym urządzeniu i tam się je odwołuje.
  ⚠️ Komputer z panelem musi wtedy działać. Plan spóźniony o ponad 10 minut (serwer wyłączony, ekspres zajęty)
  jest pomijany i trafia do historii jako nieudany. Plany są w `data/schedule.json`.
- **Zamówienie dla gości**: zbierasz kawy z menu i od domowników (z liczbą sztuk −/＋ i imieniem gościa),
  uruchamiasz raz, a panel parzy je po kolei i przed każdą następną pyta, czy kubek jest podstawiony.

### 🔧 Ekspres, konserwacja, ziarna

<table>
<tr>
<td><img src="docs/screenshots/07-machine.jpg" alt="Stan ekspresu" width="240"></td>
<td><img src="docs/screenshots/30-ekspres-prognoza.jpg" alt="Prognoza i ziarna" width="240"></td>
<td><img src="docs/screenshots/35-ostatnie-komunikaty.jpg" alt="Ostatnie komunikaty" width="240"></td>
</tr>
<tr>
<td><img src="docs/screenshots/08-care.jpg" alt="Konserwacja" width="240"></td>
<td><img src="docs/screenshots/17-mobile-kreator.jpg" alt="Kreator konserwacji" width="240"></td>
<td></td>
</tr>
</table>

- **Stan ekspresu**: komunikaty („Brak ziaren”, „Wymagane czyszczenie”), zużycie przed czyszczeniem, wymianą filtra
  i odkamienianiem, liczniki i statystyki napojów. Liczba komunikatów pojawia się na zakładce „Ekspres” (czerwona
  przy braku wody, ziaren itp., żółta przy konserwacji). **Szybkie akcje** blokują i odblokowują panel ekspresu,
  przerywają bieżący krok, restartują moduł WiFi albo usypiają ekspres.
- **Prognoza konserwacji** (szacunek) 📈: „Czyszczenie za ok. 4 dni”, „Odkamienianie za ok. 105 dni”, z tempa
  wzrostu zużycia w ostatnich 14 dniach. Pojawia się po co najmniej 2 dniach odczytów. Gdy zostają mniej niż 3 dni,
  na Moje kawy pojawia się żeton. Dane w `data/wear.jsonl`.
- **Zapas ziaren** (szacunek) 🫘: po „Uzupełniłem ziarna” (250 / 500 / 1000 g albo inna waga) panel odejmuje gramy
  za każdą kawę, także naciśniętą na samym ekspresie, na podstawie liczników napojów. Gdy ekspres zgłosi „Brak ziaren”,
  szacunek spada do zera. Gramatura na napój to przybliżenie (ekspres jej nie podaje), dlatego jest korekta
  „mielę mniej / więcej” od −20% do +30%. Dane w `data/beans.json`.
- **Ostatnie komunikaty**: kiedy pojawił się i zniknął np. „Brak ziaren” albo „Opróżnij tackę” (`data/alerts.jsonl`).
- Panel odświeża stan ekspresu w tle (najwyżej co ok. 2 minuty) tylko wtedy, gdy połączenie i tak jest otwarte,
  więc nie zabiera modułu aplikacji J.O.E.
- **Konserwacja** 🧽: czyszczenie, odkamienianie, wymiana filtra, płukanie i czyszczenie układu mleka, uruchamiane
  zdalnie. Proces, o który prosi ekspres, jest na górze. Po starcie kreator na cały ekran pokazuje bieżący krok dużą
  czcionką („Opróżnij tackę”, „Wrzuć tabletkę”), listę kontrolną i **„Zrobione, dalej”**, gdy ekspres czeka.
  Zamknięcie okna nie przerywa procesu, a „Śledź trwający proces” wraca do niego. Interaktywne kroki działają
  i zostały przetestowane.

### 📊 Statystyki

<table>
<tr>
<td><img src="docs/screenshots/14-statystyki.jpg" alt="Statystyki" width="240"></td>
<td><img src="docs/screenshots/31-statystyki-tydzien.jpg" alt="Ten tydzień i obsługa ekspresu" width="240"></td>
</tr>
</table>

- Kawy zaparzone z panelu: dziś, 7 dni, 30 dni i łącznie; kto ile pije; ulubione kawy z emoji osób, które je piją;
  godziny parzenia; ostatnie parzenia z wynikiem (gotowe, przerwane, błąd). Zakres: 7 dni, 30 dni albo wszystko.
- **Ten tydzień** wobec poprzednich 7 dni: liczba, zmiana, ulubiona kawa i kto wypił najwięcej.
- **Obsługa ekspresu**: uzupełnienia wody, opróżnienia fusów i tacki, ziarna w ostatnich 7 dniach.
- **Eksport historii do CSV** (UTF-8 z BOM; separator `;` po polsku i niemiecku, `,` po angielsku). Historia jest w `data/history.jsonl`.

### ⚙️ Ustawienia i kopie zapasowe

<table>
<tr>
<td><img src="docs/screenshots/09-settings.jpg" alt="Ustawienia" width="240"></td>
<td><img src="docs/screenshots/32-ustawienia-sygnal.jpg" alt="Sygnał Kawa gotowa" width="240"></td>
<td><img src="docs/screenshots/33-kopie.jpg" alt="Kopie zapasowe" width="240"></td>
</tr>
</table>

- **Język panelu**: polski, angielski albo niemiecki, osobno na każdym urządzeniu, bez przeładowania strony.
- Sygnał **Kawa gotowa**: dźwięk i wibracja, osobno na każdym urządzeniu.
- **Ustawienia ekspresu**: twardość wody, auto-off, język wyświetlacza, jednostki, tryb parzenia i quality assistant.
  Każda zmiana wymaga potwierdzenia przed zapisem w ekspresie. Tu jest też moduł WiFi i ponowne parowanie.
- **Kopia zapasowa profili** 💾: „Pobierz kopię” zapisuje profile i kawy do JSON, a „Wczytaj kopię” dodaje je albo
  zastępuje wszystkie (po potwierdzeniu). Działa także bez sparowanego ekspresu.
- **Kopie automatyczne**: raz na dobę serwer zapisuje profile, historię, plany, ziarna i komunikaty do
  `data/backups/RRRR-MM-DD.zip` i trzyma 14 ostatnich. Każdą można pobrać albo przywrócić (przed przywróceniem
  serwer robi dzisiejszą kopię).

### 🧪 Wszystkie funkcje API

<img src="docs/screenshots/10-advanced.jpg" alt="Wszystkie funkcje" width="240">

Konsola ze wszystkimi 53 komendami biblioteki `jura-connect`, wygenerowana z jej rejestru, z wyszukiwarką i opisami.
Przyciski „Odczyt”, „Zmieniają stan” i „Niedostępne” wybierają grupę. Komendy tylko do odczytu działają od razu,
pozostałe wymagają potwierdzenia. Wynik pojawia się w konsoli zadokowanej nad dolnym paskiem.

### 📶 Parowanie i kreator konfiguracji

<table>
<tr>
<td><img src="docs/screenshots/11-parowanie.jpg" alt="Parowanie" width="240"></td>
<td><img src="docs/screenshots/19-kreator-ustawienia.jpg" alt="Kreator konfiguracji w Ustawieniach" width="240"></td>
<td><img src="docs/screenshots/20-kreator-witaj.jpg" alt="Kreator: powitanie" width="240"></td>
</tr>
</table>

- **Parowanie** z panelu, patrz [Szybki start](#-szybki-start). Model rozpoznaje się sam przy parowaniu: panel pyta
  moduł o numer artykułu i wybiera profil ekspresu z katalogu J.O.E. w `jura-connect`. Gdy się nie da, zostaje przy
  E8 (EF1120) albo profilu podanym w `--machine-type`.
- **Kreator konfiguracji** (włączany w **Ustawieniach → Kreator konfiguracji**, domyślnie wyłączony, osobno na każdym
  urządzeniu): od ekspresu „prosto z pudełka” do pierwszej kawy: język, sieć WiFi dla ekspresu przez Bluetooth,
  parowanie i pierwszy profil. Status: działa i został przetestowany.

<details>
<summary><b>Kreator konfiguracji krok po kroku</b></summary>

<table>
<tr>
<td><img src="docs/screenshots/21-kreator-ekspres.jpg" alt="Kreator: wybór ścieżki" width="200"></td>
<td><img src="docs/screenshots/22-kreator-bluetooth.jpg" alt="Kreator: Bluetooth" width="200"></td>
<td><img src="docs/screenshots/23-kreator-wifi.jpg" alt="Kreator: sieć WiFi" width="200"></td>
</tr>
<tr>
<td><img src="docs/screenshots/24-kreator-laczenie.jpg" alt="Kreator: łączenie" width="200"></td>
<td><img src="docs/screenshots/25-kreator-parowanie.jpg" alt="Kreator: parowanie" width="200"></td>
<td><img src="docs/screenshots/26-kreator-profil.jpg" alt="Kreator: pierwszy profil" width="200"></td>
</tr>
<tr>
<td><img src="docs/screenshots/27-kreator-gotowe.jpg" alt="Kreator: gotowe" width="200"></td>
<td></td>
<td></td>
</tr>
</table>

Każdy krok zajmuje cały ekran, z paskiem postępu („Krok 2 z 5: Ekspres”) i okrągłym przyciskiem „Wstecz” obok
głównego przycisku. Po włączeniu w Ustawieniach pojawia się przycisk „Kreator konfiguracji”, a gdy ekspres nie jest
sparowany, kreator otwiera się sam i jest też na banerze „Ekspres niesparowany”.

1. **Witaj.** Wybór języka panelu, od razu zmienia język kreatora. „Pomiń, skonfiguruję później” zamyka kreator
   do następnego otwarcia panelu.
2. **Twój ekspres.** „Jest już w sieci WiFi” prowadzi od razu do parowania (krok 6). „Nowy albo jeszcze bez WiFi”
   przekazuje modułowi sieć domową przez Bluetooth. Na serwerze, który ma już parowanie, czerwone ostrzeżenie mówi,
   że nowe parowanie zastąpi obecne.
3. **Bluetooth na komputerze z panelem.** Ekspresu szuka komputer, na którym działa serwer, a nie telefon, więc
   ekspres musi stać do kilku metrów od tego komputera. Ramka stanu mówi „Bluetooth działa” albo nazywa problem
   (brak `bleak`, Bluetooth wyłączony, brak zgody systemu, brak adaptera) z podpowiedzią dla macOS, Windows albo
   Linuksa. „Szukaj ekspresu” tylko słucha rozgłoszeń przez ok. 6 s. Bez Bluetooth „Dalej” prowadzi do
   „Najpierw WiFi w aplikacji J.O.E.”.
4. **Sieć WiFi.** Nazwa jest podpowiadana, jeśli system ją ujawnia. Działają tylko sieci 2,4 GHz (kanały 1–11);
   przy sieci 5 GHz panel ostrzega. Błędne dane odetną moduł od sieci aż do resetu modułu na ekspresie, dlatego
   „Wyślij do ekspresu” wymaga zaznaczenia „Sprawdziłem nazwę i hasło sieci”. Serwer sprawdza jeszcze raz:
   nazwa 1–32 bajty, hasło 8–63 znaki albo puste.
5. **Łączenie.** Trzy etapy na żywo: wysyłanie → ekspres łączy się z WiFi → szukanie go w sieci domowej. „Anuluj”
   działa w każdej chwili. Gdy ekspres się nie pojawi: „Popraw dane sieci” albo konfiguracja w J.O.E.
6. **Znajdź i sparuj.** Parowanie zaczyna się samo pod znalezionym adresem. Naciśnij OK na ekspresie.
7. **Kto pije kawę?** Imię i emoji pierwszego domownika albo „Później”.
8. **Gotowe!** Podsumowanie i „Do moich kaw”.

Zamknięcie (✕ albo Esc) przerywa trwające łączenie. Hasło WiFi idzie tylko do modułu: panel nie zapisuje go
w plikach, logach, historii zadań, odpowiedziach API ani w pamięci przeglądarki.

**Tryby symulacji**

| | `python run.py --simulator` | `python run.py --simulate-setup` |
|---|---|---|
| Ekspres w panelu | wbudowany symulator, domyślnie „sparowany” (przełącznik w Ustawieniach) | brak parowania na starcie |
| Moduł WiFi | symulowany | symulowany |
| Parowanie w kreatorze | **próbne**: prawdziwy handshake z symulowanym ekspresem, nic się nie zapisuje | **prawdziwe** z symulatorem ekspresu na tym komputerze |
| Dane | `profiles.simulator.json` | `credentials.simulate.json`, `profiles.simulate.json`, `history.simulate.jsonl` (świeży start za każdym razem) |

Przełącznik **„Symulator: sparowanie z ekspresem”** (tylko `--simulator`) sprawia, że panel zachowuje się jak przed
sparowaniem: baner, okno parowania i kreator. „Szukaj w sieci” znajduje wtedy wbudowany symulator, więc można go
sparować ponownie. Stan jest tylko w pamięci (po restarcie znów „sparowany”); poza symulatorem żądanie dostaje `404`,
w trakcie parzenia `409`. Symulator nigdy nie paruje się z adresem spoza tego komputera. `--simulate-setup` ma warianty
błędów: `join-fail` i `no-bluetooth`. Bez `--store` i `--data` nie dotyka prawdziwego parowania ani profili.

Skan Bluetooth jest tylko do odczytu i działa w osobnym procesie (opcjonalny `bleak` z `requirements-ble.txt`).
`tools/ble_recon.py` to narzędzie tylko do odczytu do rozpoznawania modułu (skan, porównanie dwóch skanów, usługi GATT).

</details>

### 📱 Telefon, ikona i języki

<table>
<tr>
<td><img src="web/icons/icon-192.png" alt="Ikona skrótu na ekranie początkowym" width="120"></td>
<td>

- **Jeden układ, zrobiony pod telefon**, na każdej szerokości ekranu. Zakładki w pasku przypiętym do dołu: Moje kawy,
  Ekspres, Statystyki i „Więcej” (Konserwacja, Ustawienia, Wszystkie funkcje). Okna wysuwają się od dołu, a edytor
  i kreatory zajmują cały ekran.
- **Skrót na ekranie początkowym** z ikoną filiżanki na bursztynowym tle i krótką animacją parującej filiżanki przy
  otwarciu. Jeśli skrót był dodany wcześniej, usuń go i dodaj ponownie (telefon zapamiętuje starą ikonę).
- **Trzy języki**: 🇵🇱 polski, 🇬🇧 angielski, 🇩🇪 niemiecki. Przy pierwszym otwarciu panel wybiera język przeglądarki
  (inny niż te trzy daje polski). Tłumaczone są nazwy napojów wszystkich ekspresów V2, komunikaty ekspresu i serwera;
  nie są tłumaczone imiona i notatki wpisane przez domowników ani opisy komend biblioteki.
  Słowniki: `web/js/locales/`; `python tools/check_locales.py` sprawdza klucze i zmienne.
- **Gotowy do aplikacji natywnej**: wyłącznie mobilne SPA bez frameworka i CDN, z manifestem PWA, które rozmawia
  z serwerem przez API JSON, więc można je opakować w WebView. Logika ekspresu (`jura-connect`) zostaje na serwerze.

</td>
</tr>
</table>

## ☕ Obsługiwane ekspresy

Panel obsługuje **wyłącznie moduł JURA WiFi Connect V2** (konfigurowany przez Bluetooth w J.O.E., sterowany po WiFi,
TCP 51515). Starszy moduł WiFi Connect i moduły Bluetooth Smart Connect nie są obsługiwane.

- ✅ **Przetestowano** na JURA **E8 (ED)**, profil EF1120, na prawdziwym ekspresie i na symulatorze.
- 🔍 **Model rozpoznaje się sam** przy parowaniu (przetestowane). Profil wyznacza listę napojów, zakresy parametrów i ustawienia.
- ⚠️ Pozostałe modele mają w bibliotece własne profile, ale na prawdziwym sprzęcie nie były sprawdzane.

| Seria | Modele (wersja i profil `jura-connect`) |
|---|---|
| C | C3 (EA) EF1089 · C8 (EA) EF1090 · C9 (EA) EF1184 |
| E | E4 (EA) EF1031 · E6 (EC/ECS) EF1030 · **E8 (EB) EF538 · E8 (EC) EF1092 · E8 (ED) EF1120** |
| ENA | ENA 4 (EA/EB) EF1013 · ENA 5 (EA) EF1148 · ENA 8 (EC/ECS) EF1070 |
| GIGA | GIGA 6 (EA) EF566 · GIGA 10 (EA) EF1065 · GIGA W10 (EA) EF1097 |
| J | J8 (EA) EF1069 · J8 twin (EA) EF1060 · J10 (EA) EF539 · J10 twin (EA) EF1139 |
| S | S8 (EB) EF1091 / EF1151 |
| W | W8 (EA) EF1096 |
| X | X4 (EA) EF1105 · X4 (EB) EF1105¹ · X4c (EA) EF1128 · X10 (EA/EB) EF1100 · X10c (EA) EF1127 |
| Z | Z10 (EA) EF545 · Z10 (EB) EF1106 |

¹ X4 (EB) jest tylko na liście Espresso Planet.

Źródło: zestawienia zgodności sprzedawców (Espresso Planet, Crema), bo JURA nie publikuje listy w formie, którą dało
się pobrać. Zgodność konkretnego egzemplarza najpewniej sprawdzisz w aplikacji J.O.E. albo w instrukcji ekspresu.
Jeśli Twój model jest na liście, ale panel go nie rozpoznał, zgłoś to w issue z numerem artykułu
z **Ekspres → Urządzenie**.

## 🏗️ Architektura

```
run.py               launcher: wykrywa system, tworzy .venv, instaluje paczki, startuje serwer
run.sh / run.bat     nakładki uruchamiające run.py na macOS/Linux i Windows
requirements-ble.txt opcjonalnie bleak (Bluetooth w kreatorze konfiguracji)
tools/check_locales.py  kompletność słowników (klucze, zmienne, liczba mnoga)
docs/screenshots/    zrzuty ekranu do README (symulator); en/ to wersja angielska
web/                 SPA bez frameworka i bez CDN (działa offline)
  icons/             ikona panelu (icon.svg) i jej wersje PNG
  fonts/             czcionki Inter i Space Grotesk (OFL), serwowane lokalnie
  js/app.js          widoki, edytor, parzenie, statystyki, kreatory, konsola
  js/drinks.js       parametryczne ilustracje SVG napojów
  js/i18n.js, tr.js  nazwy alertów, stanów, ustawień i procesów; tr(), liczba mnoga, daty
  js/locales/        słowniki pl.js, en.js, de.js
server/
  app.py             serwer HTTP (stdlib), API JSON, pliki statyczne, planista
  gateway.py         JEDNO połączenie z modułem, kolejka, zadania parzenia
  messages.py        kody komunikatów dla panelu (code + params)
  profiles.py        profile + kawy w data/profiles.json (zapis atomowy)
  history.py         historia parzeń w data/history.jsonl
  schedule.py        kawa na później w data/schedule.json
  meter.py           dziennik komunikatów, prognoza konserwacji, zapas ziaren
  backup.py          dzienna kopia data/ do data/backups/*.zip (14 ostatnich)
  provision.py       kreator: stan Bluetooth, skan, zadanie konfiguracji WiFi, symulowany moduł
  ble_probe.py       skan Bluetooth tylko do odczytu, w osobnym procesie
```

**Dlaczego „gateway”:** moduł WiFi Connect przyjmuje tylko jedno połączenie i zrywa szybkie, kolejne połączenia
(`Connection reset by peer`). Serwer trzyma więc jedno połączenie, szereguje komendy i rozłącza się po 20 s
bezczynności, żeby J.O.E. w telefonie też mogła się połączyć. W trakcie parzenia inne komendy dostają `409`
(ekspres zajęty).

**Komunikaty serwera** mają obok polskiego tekstu `code` i `params`
(np. `{"error": "…", "code": "busy_job", "params": {"title": "Latte"}}`), a panel tłumaczy znane kody.

## 🔒 Bezpieczeństwo

> [!WARNING]
> **Nie ma logowania.** Każdy w tej samej sieci WiFi może otworzyć panel i parzyć kawę. Używaj go w zaufanej sieci
> domowej, a w publicznej uruchamiaj z `--host 127.0.0.1`.

| Ochrona | Jak |
|---|---|
| Tylko klienci lokalni | loopback, prywatne IPv4 (10/8, 172.16/12, 192.168/16) i link-local; adresy VPN/CGNAT (100.64/10) i publiczne dostają `403` |
| DNS rebinding | nagłówek `Host` musi być `localhost`, adresem IP albo nazwą tego komputera (`nazwa.local`) |
| CSRF | każde żądanie zmieniające stan wymaga `X-Jura-App: 1`, którego inne strony nie wyślą bez preflightu CORS, a na ten serwer nie odpowiada |
| Sekret parowania | `auth_hash` nigdy nie trafia do przeglądarki; parowanie przyjmuje tylko prywatne IPv4 i wymaga `confirm: true` |
| Potwierdzenia | parzenie, konserwacja, ustawienia i WiFi wymagają okna z potwierdzeniem, a serwer przyjmuje je tylko z `confirm: true`. Wyjątek: „Zrobione, dalej” w kreatorze konserwacji odpowiada na prośbę ekspresu w procesie, który już zatwierdzono; pominięcie kroku wymaga potwierdzenia |
| Sprawdzenie przepisu | przepis jest budowany i walidowany lokalnie; odpowiedź `@tp:00` (ekspres odrzucił przepis) kończy zadanie i niczego nie parzy |
| Hasło WiFi | idzie z żądania prosto do modułu; nie jest zapisywane, logowane ani zwracane. Panel działa po HTTP, więc hasło wpisane na telefonie przechodzi przez sieć domową otwartym tekstem |
| Bluetooth | skan tylko słucha, w osobnym procesie, więc odmowa uprawnień nie wyłączy serwera |

## ✅ Co jest sprawdzone

| Obszar | Status |
|---|---|
| Odczyt stanu, liczników, statystyk, ustawień | ✅ sprawdzone na E8 (ED) |
| Parzenie bez opcji dodatkowych | ✅ przetestowane na E8 (ED), w bibliotece także na S8/E6 |
| Lightbrew / Sweet foam, „przerwa mleko → kawa” | ✅ działają, przetestowane (symulator odrzuca 17-bajtowy przepis E8) |
| Interaktywne kroki konserwacji | ✅ działają, przetestowane |
| Parowanie z panelu, rozpoznawanie modelu | ✅ działają, przetestowane |
| Kreator konfiguracji, dane WiFi przez Bluetooth | ✅ działają, przetestowane (kreator włączany w Ustawieniach) |
| Ostatnie komunikaty, Cofnij, kopie automatyczne | ✅ sprawdzone na symulatorze |
| Języki panelu (PL, EN, DE) | ✅ są |
| Inne ekspresy z WiFi Connect V2 | ⚠️ profile z biblioteki, sprawdzone tylko na symulatorze (np. X4, S8) |
| Kawa na później (parzy serwer panelu) | ⚠️ sprawdzone na symulatorze; samo parzenie to to samo polecenie, co „Parz” |
| Prognoza konserwacji, zapas ziaren | ⚠️ szacunki; sprawdzone na symulatorze i testami z atrapą. Symulator nie zwiększa liczników napojów, więc odejmowanie ziaren po parzeniu sprawdzi dopiero prawdziwy ekspres |
| PMode, timer ekspresu (`coffee-timer`, tylko w konsoli), języki ekspresu | ⚠️ eksperymentalne, tylko symulator |
| `language-download` | ❌ celowo niedostępne (wymaga pliku S-record) |
| Aktualizacja firmware modułu (OTA) | ❌ pominięta, bo grozi trwałym uszkodzeniem modułu |

<details>
<summary><b>Szczegóły testów</b></summary>

Aplikację testowano end-to-end w headless Chrome na wbudowanym symulatorze: profile, edytor, zapis, parzenie
(sukces, odrzucenie przepisu, anulowanie), komendy niszczące z potwierdzeniem i widok 390 px. Parowanie z panelu
przetestowano na symulatorze: start bez poświadczeń, sparowanie, anulowanie, restart z zapisanymi poświadczeniami.
Na prawdziwym ekspresie najpierw wykonano wyłącznie odczyty; później autor przetestował na nim także parzenie
(w tym Lightbrew, Sweet foam i przerwę mleko → kawa), parowanie z panelu, rozpoznawanie modelu, interaktywne kroki
konserwacji oraz konfigurację WiFi i Bluetooth.

Układ tylko mobilny i przełącznik sparowania sprawdzono w Chrome na symulatorze: wszystkie widoki przy 390 px, a przy
1280 px Moje kawy, edytor, potwierdzenie parzenia, okno parowania, kreator konserwacji, pierwszy krok kreatora
konfiguracji i „Wszystkie funkcje”. Przełącznik sparowania sprawdzono przez API: wyłączenie, ponowne parowanie,
parzenie i odczyt po nim, `409` w trakcie parzenia i `404` poza symulatorem.

Kreator konfiguracji sprawdzono w Chrome po polsku, angielsku i niemiecku przy 1280, 390 i 360 px: samoczynne
otwarcie, zmiana języka, „Pomiń” i zamknięcie, wejście z banera i z Ustawień, nieudane i udane parowanie, założenie
pierwszego profilu, pełna ścieżka na symulowanym module, ekspres niepojawiający się w sieci, anulowanie, za krótkie
hasło, wyłączony Bluetooth, brak `bleak` i prawdziwy Bluetooth na Macu (brak odpowiedzi, najpewniej z braku zgody
systemu). Hasło testowe nie pojawiło się w logu serwera, w plikach danych, w `/api/jobs`, `/api/gateway`,
`/api/setup/status` ani w pamięci przeglądarki.

Funkcje z grudnia 2026 (zwykła kawa o tej porze, „Kawa gotowa”, „Ten tydzień” i CSV, kawa na później) sprawdzono
na symulatorze przy 390 i 360 px we wszystkich trzech językach, bez poziomego przewijania: podpowiedź z zasianej
historii, sygnał tylko po udanym parzeniu, CSV z BOM UTF-8, liczby tygodnia z ręcznym przeliczeniem oraz kawę na
później (odmowy przy braku potwierdzenia, terminie krótszym niż minuta lub dalszym niż 30 dni i nieznanych opcjach;
zapis, odwołanie i plan na za 70 s zaparzony przez serwer i zapisany w historii). Ekspres zajęty, plan spóźniony
ponad 10 minut i brak parowania sprawdzono z atrapą ekspresu. Okno dnia i godziny sprawdzono przy 390, 360 i 320 px.

Funkcje z trzeciej rundy (Cofnij, kopie automatyczne, ostatnie komunikaty, prognoza konserwacji, zapas ziaren)
sprawdzono testami jednostkowymi (prognoza z syntetycznych odczytów i jej restart po konserwacji, odejmowanie ziaren
i nowa linia bazowa, dziennik komunikatów, tworzenie, przycinanie i odczyt kopii, przywracanie z wykrywaniem
konfliktu), z atrapą ekspresu (odczyt po parzeniu, reakcja na „Brak ziaren”), przez API na symulatorze oraz w Chrome
przy 390 i 360 px we wszystkich trzech językach.

Języki: polski wygląda tak samo jak przed tłumaczeniem; angielski i niemiecki nie mają polskich tekstów, surowych
kluczy ani poziomego przewijania; zmiana działa bez przeładowania; nazwy napojów sprawdzono na profilach S8 (EF1091)
i X4 (EF1105).

Launcher sprawdzono na macOS (start bez `.venv`, ponowna instalacja po zmianie `requirements.txt`, uszkodzone `.venv`,
start z Pythona 3.9) oraz z konsolą w kodowaniu `cp1252`, takim jak na Windows.

**Nie sprawdzono:**

- dodawania skrótu na ekranie początkowym iPhone'a ani Safari na iOS w ogóle (w tym pól daty i godziny oraz dźwięku);
- kawy na później na prawdziwym ekspresie;
- na prawdziwym E8: odejmowania ziaren z liczników i trafności obu szacunków;
- launchera na Linuksie i Windows (`run.bat`, `.venv\Scripts`, `py -3.x`): napisany według dokumentacji, jeszcze nieuruchomiony.

</details>
