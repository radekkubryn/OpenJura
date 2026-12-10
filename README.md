# Jura: lokalny panel ekspresu

Lokalna aplikacja webowa do sterowania ekspresami JURA z modułem **WiFi Connect V2** (TCP 51515).
Zbudowana na bibliotece [`jura-connect`](https://pypi.org/project/jura-connect/)
(protokół odtworzony z aplikacji J.O.E.). Przetestowana na ekspresie **JURA E8 (ED)**, obsługuje wszystkie ekspresy
z tym modułem ([lista zgodnych ekspresów](#obsługiwane-ekspresy)). Model rozpoznaje sama przy parowaniu.

English version: [README.en.md](README.en.md).

- **Profile domowników** z własnymi kawami: moc, ilość wody, temperatura, pianka, opcje.
- **Edytor kawy** z podglądem na żywo. Ilustracja SVG zmienia się razem z parametrami.
- **Parzenie z podglądem postępu** (ramki `@TV:`) i przyciskiem „Przerwij” (`@TG:FF`).
- **Szybkie parzenie**: „Powtórz” ostatnią kawę jednym dotknięciem i link do konkretnej kawy (skrót na iPhonie, naklejka NFC).
- **Zwykle o tej porze**: gdy w ostatnich 30 dniach ktoś pił tę samą kawę co najmniej 3 razy w oknie ±90 minut od obecnej godziny, Moje kawy podsuwają ją zamiast ostatniej.
- **Kawa gotowa**: krótki dźwięk, wibracja (tylko Android) i „☕ Gotowe” w tytule karty po zaparzeniu. Włączane osobno na każdym urządzeniu w Ustawieniach.
- **Kawa na później**: wybierz dzień i godzinę (do 30 dni naprzód), a serwer panelu sam zaparzy zapisaną kawę o tej porze zwykłym poleceniem parzenia, także z Lightbrew i Sweet foam. Plany widać i odwołuje się je na Moje kawy, na każdym urządzeniu. Komputer z panelem musi wtedy działać; plan spóźniony o ponad 10 minut (serwer wyłączony, ekspres zajęty) jest pomijany i trafia do historii jako nieudany. Plany są w `data/schedule.json`.
- **Prognoza konserwacji** (szacunek): „Czyszczenie za ok. 2 dni”, „Odkamienianie za ok. 26 dni” pod wskaźnikami zużycia, z tempa wzrostu zużycia w ostatnich 14 dniach. Prognoza pojawia się po co najmniej 2 dniach odczytów. Gdy zostają mniej niż 3 dni, na Moje kawy pojawia się żeton. Dane w `data/wear.jsonl`.
- **Zapas ziaren** (szacunek): po „Uzupełniłem ziarna” (250 / 500 / 1000 g albo inna waga) panel odejmuje gramy za każdą kawę, także naciśniętą na samym ekspresie, na podstawie liczników napojów. Pokazuje „Ziaren na ok. 3 dni”, a gdy ekspres zgłosi „Brak ziaren”, szacunek spada do zera. Gramatura na napój to przybliżenie (ekspres jej nie podaje), dlatego jest korekta „mielę mniej / więcej” od −20% do +30%. Dane w `data/beans.json`.
- **Ostatnie komunikaty**: zakładka Ekspres pokazuje, kiedy pojawił się i zniknął np. „Brak ziaren” albo „Opróżnij tackę”. Statystyki liczą uzupełnienia wody i opróżnienia fusów i tacki w ostatnich 7 dniach. Komunikaty zapisują się, gdy panel odczytuje stan ekspresu (`data/alerts.jsonl`).
- **Cofnij usunięcie**: usuniętą kawę albo profil można przywrócić przez 6 s przyciskiem „Cofnij” w powiadomieniu, z tym samym miejscem na liście i licznikami.
- **Zamówienie dla gości**: zbierasz kawy z menu i od domowników (z liczbą sztuk −/＋ i imieniem gościa), uruchamiasz raz, a panel parzy je po kolei i przed każdą następną pyta, czy kubek jest podstawiony.
- **Ostrzeżenia ekspresu wszędzie**: liczba komunikatów na zakładce „Ekspres” i ostrzeżenie w oknie parzenia (np. „Brak ziaren”).
- **Statystyki domowników**: kto ile pije, ulubione kawy, godziny parzenia, ostatnie parzenia, podsumowanie „Ten tydzień” (porównanie z poprzednimi 7 dniami) i eksport historii do CSV.
- **Stan ekspresu**: komunikaty, zużycie do konserwacji, liczniki, statystyki napojów.
- **Konserwacja z kreatorem krok po kroku**: czyszczenie, odkamienianie, filtr, płukanie i czyszczenie układu mleka.
- **Porządek w kawach**: duplikowanie, kopiowanie do innego profilu, zmiana kolejności.
- **Konfiguracja ekspresu**: twardość wody, auto-off, język, jednostki, tryb parzenia i moduł WiFi, a nowy ekspres można skonfigurować przez WiFi i Bluetooth. Do tego kopia zapasowa profili oraz **automatyczna kopia dzienna**: serwer raz na dobę zapisuje profile, historię, plany, ziarna i komunikaty do `data/backups/RRRR-MM-DD.zip`, trzyma 14 ostatnich, a w Ustawieniach każdą można pobrać albo przywrócić (przed przywróceniem serwer robi dzisiejszą kopię).
- **Wszystkie funkcje API**: konsola z 53 komendami biblioteki, wygenerowana z jej rejestru.
- **Trzy języki panelu**: polski, angielski i niemiecki, wybierane osobno na każdym urządzeniu.
- **Aplikacja mobilna**: panel jest zrobiony pod telefon, a na komputerze wygląda tak samo (jedna wąska kolumna). Skrót na ekranie początkowym ma ikonę w stylu panelu.
- **[Kreator konfiguracji ekspresu](#kreator-konfiguracji-ekspresu)**: język, sieć WiFi przez Bluetooth, parowanie i pierwszy profil, krok po kroku. Działa i został przetestowany.
- **Gotowy do konwersji na aplikację natywną iOS i Android**: mobilny interfejs (SPA bez frameworka i CDN, z manifestem PWA) rozmawia z serwerem przez osobne API JSON, więc można go opakować w aplikację natywną.

## Obsługiwane ekspresy

Panel obsługuje **wyłącznie moduł JURA WiFi Connect V2** (konfigurowany przez Bluetooth w aplikacji J.O.E.,
sterowany po WiFi, port TCP 51515). Starszy moduł WiFi Connect i moduły Bluetooth (Smart Connect) nie są obsługiwane.

- **Przetestowano** na JURA **E8 (ED)**, profil EF1120, na prawdziwym ekspresie i na symulatorze
  (szczegóły w sekcji [Co jest sprawdzone](#co-jest-sprawdzone-a-co-eksperymentalne)).
- **Model rozpoznaje się sam** przy parowaniu: panel pyta moduł o numer artykułu i wybiera profil ekspresu
  z katalogu J.O.E., który dostarcza `jura-connect`. Profil wyznacza listę napojów, zakresy parametrów i ustawienia.
  Rozpoznawanie działa i zostało przetestowane.
  Gdy modelu nie da się rozpoznać, panel zostaje przy profilu E8 (EF1120) albo podanym w `--machine-type`.
- Pozostałe modele z listy mają w bibliotece własne profile, ale na prawdziwym sprzęcie nie były sprawdzane.

Ekspresy zgodne z WiFi Connect V2 (w nawiasie wersja modelu i profil `jura-connect`):

| Seria | Modele |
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

Źródło listy: zestawienia zgodności sprzedawców (Espresso Planet, Crema), bo JURA nie publikuje jej w formie,
którą dało się pobrać. Zgodność konkretnego egzemplarza najpewniej sprawdzisz w aplikacji J.O.E.
albo w instrukcji ekspresu. Jeśli Twój model jest na liście, ale panel go nie rozpoznał, zgłoś to w issue
z numerem artykułu z **Ekspres → Urządzenie**.

## Jak to wygląda

Zrzuty pochodzą z wbudowanego symulatora (`--simulator`) z profilami testowymi **Radek**, **Gosia** i **Zuzia**
oraz przykładową historią parzeń (historia nie trafia do gita).
Profile są zapisane na stałe w [`data/profiles.simulator.json`](data/profiles.simulator.json),
więc symulator startuje z nimi od razu. Profile prawdziwego ekspresu są osobno, w `data/profiles.json`.
Na prawdziwym ekspresie panel wygląda tak samo. Różnią się tylko komunikaty i liczniki.

Panel jest aplikacją mobilną: wszystkie zrzuty są z ekranu telefonu (390 px), a na komputerze panel pokazuje ten sam
układ jako jedną kolumnę o szerokości telefonu na środku okna. Napis „SYMULATOR” w nagłówku i przełącznik
sparowania w Ustawieniach są tylko w trybie symulacji.

### Profile domowników

<img src="docs/screenshots/01-profile.jpg" alt="Wybór profilu" width="260">

Panel zaczyna od pytania „Kto dziś pije kawę?”. Każdy domownik ma własny profil z emoji, kolorem
i licznikiem zaparzeń. Wybrany profil przeglądarka zapamiętuje, więc na telefonie wybiera się go raz.

<img src="docs/screenshots/02-moje-kawy.jpg" alt="Moje kawy" width="260">

„Moje kawy” to zapisane napoje danej osoby. Na karcie widać ilustrację napoju, jego nazwę, liczbę zaparzeń
i skrót parametrów (moc, ilość wody, temperatura). Pełne parametry i notatka są w edytorze.
Kawę parzy się jednym przyciskiem „Parz”. Nad kawami jest ostatnio parzona kawa z przyciskiem „Powtórz”.
Na górze przełącznik „Moje kawy | Menu ekspresu” przełącza się między własnymi kawami a menu ekspresu.
Dotknięcie imienia w nagłówku otwiera „Edytuj profil” i „Zmień profil”.

Przycisk „⋯” na karcie otwiera opcje kawy: edycję, duplikat, kopię do innego profilu, przesunięcie
wcześniej albo dalej, link do skrótu i usunięcie. Na komputerze kolejność zmienia się też przeciąganiem kart.

**Link do skrótu** (`#/brew/<profil>/<kawa>`) otwiera panel od razu na potwierdzeniu parzenia tej kawy.
Na iPhonie można z niego zrobić skrót w aplikacji Skróty („Otwórz adresy URL”), a na Androidzie albo iPhonie
zapisać go na naklejce NFC przy ekspresie. Potwierdzenie zostaje, więc sam link niczego nie zaparzy.

### Edytor kawy

<img src="docs/screenshots/03-edytor.jpg" alt="Edytor kawy" width="260">

Na górze edytora wybiera się napój z menu ekspresu, a niżej ustawia jego parametry.
Zakresy suwaków pochodzą z profilu ekspresu (na zrzutach E8, EF1120). Moc to dziesięć pasków do dotknięcia.
Podgląd pod paskiem napojów zmienia się na żywo razem z parametrami. W napojach mlecznych rosną też warstwy mleka i pianki.
Na telefonie edytor zajmuje cały ekran, a przyciski „Zaparz bez zapisu” i „Zapisz zmiany” są przyklejone do dołu.
Opcje Lightbrew i Sweet foam oraz przerwa mleko → kawa działają i zostały przetestowane. Znaczniki „Eksperymentalne” przy nich w edytorze pochodzą z danych profilu ekspresu.

### Parzenie

<img src="docs/screenshots/04-potwierdzenie.jpg" alt="Potwierdzenie parzenia" width="260">

Każde parzenie wymaga potwierdzenia. Panel wysuwany od dołu pokazuje podsumowanie przepisu i adres ekspresu,
do którego trafi polecenie. „Parz teraz” jest nieaktywne, dopóki nie zaznaczysz „Rozumiem i potwierdzam”.
Jeśli ekspres zgłasza problem (np. „Brak ziaren”, „Uzupełnij wodę”), panel pokazuje też ostrzeżenie z ostatnio odczytanym stanem.

<img src="docs/screenshots/05-parzenie.jpg" alt="Parzenie z postępem" width="260">

W trakcie parzenia panel pokazuje postęp z ramek `@TV:` ekspresu: procent i aktualny krok, np. „Nalewanie wody”.
Ilustracja napełnia się razem z postępem. „Przerwij” wysyła `@TG:FF` i zatrzymuje parzenie.

### Menu ekspresu

<img src="docs/screenshots/06-menu.jpg" alt="Menu ekspresu" width="260">

Menu zawiera wszystkie napoje z profilu Twojego ekspresu (na zrzutach 12 napojów E8, EF1120). Każdy można zaparzyć z ustawieniami domyślnymi
albo dostosować („Dostosuj”) i zapisać do swojego profilu. Menu otwiera się przełącznikiem „Menu ekspresu” na górze zakładki „Moje kawy”.

### Stan ekspresu

<img src="docs/screenshots/07-machine.jpg" alt="Stan ekspresu" width="260">

Ten widok pokazuje komunikaty ekspresu (np. „Brak ziaren”, „Wymagane czyszczenie”) i zużycie przed konserwacją:
czyszczenie, filtr i odkamienianie. Niżej są liczniki i statystyki napojów. „Szybkie akcje” blokują panel
ekspresu, przerywają bieżący krok, restartują moduł WiFi albo usypiają ekspres.

Panel odświeża stan ekspresu w tle (najwyżej co ok. 2 minuty), gdy połączenie z ekspresem i tak jest otwarte,
np. po parzeniu albo odczycie. Sam nie otwiera połączenia, żeby nie zabierać modułu aplikacji J.O.E.
Liczba komunikatów wymagających uwagi
pojawia się na zakładce „Ekspres” (czerwona przy braku wody, ziaren itp., żółta przy konserwacji).

### Statystyki

<img src="docs/screenshots/14-statystyki.jpg" alt="Statystyki" width="260">

Statystyki pokazują kawy zaparzone z panelu: ile dziś, w tygodniu, w miesiącu i łącznie, kto ile pije,
ulubione kawy (z emoji osób, które je piją), godziny parzenia i ostatnie parzenia z wynikiem
(gotowe, przerwane, błąd). Zakres to 7 dni, 30 dni albo cała historia.
Historia zapisuje się w `data/history.jsonl` (symulator: `data/history.simulator.jsonl`) i nie trafia do gita.
Zrzut pokazuje przykładową historię wygenerowaną dla symulatora.

### Konserwacja

<img src="docs/screenshots/08-care.jpg" alt="Konserwacja" width="260">

Stąd uruchamia się zdalnie czyszczenie, odkamienianie, wymianę filtra oraz płukanie i czyszczenie układu mleka.
Procesy są na liście, a ten, o który prosi ekspres, jest na górze i wyróżniony.
Każdy proces wymaga potwierdzenia, bo trzeba przy nim podejść do ekspresu (tabletka, odkamieniacz, woda).

<img src="docs/screenshots/17-mobile-kreator.jpg" alt="Kreator konserwacji" width="300">

Po starcie procesu panel otwiera kreator na cały ekran. Pokazuje bieżący krok dużą czcionką („Opróżnij tackę”, „Wrzuć tabletkę”),
listę kroków jako listę kontrolną i przycisk „Zrobione, dalej”, gdy ekspres czeka na potwierdzenie.
Są też „Następny krok”, „Przerwij” i link „Pomiń krok quality assistant”.
Zamknięcie okna nie przerywa procesu, a „Śledź trwający proces” wraca do niego później.
Kroki procesów odtworzono z aplikacji J.O.E. Interaktywne kroki działają i zostały przetestowane.

### Ustawienia

<img src="docs/screenshots/09-settings.jpg" alt="Ustawienia" width="260">

Na górze jest **język panelu** (polski, angielski, niemiecki). Ustawienia ekspresu niżej to twardość wody
(suwak z przyciskiem „Zapisz”) oraz auto-off, język wyświetlacza ekspresu, jednostki, tryb parzenia i quality assistant
jako wiersze: dotknięcie wiersza otwiera panel z opcjami, a „Zapisz” prosi jeszcze o potwierdzenie.
Dalej jest moduł WiFi. Zapis każdej zmiany w ekspresie wymaga potwierdzenia. Tu jest też ponowne parowanie, np. po zmianie IP.

Na dole jest **kopia zapasowa profili**: „Pobierz kopię” zapisuje profile i kawy do pliku JSON,
a „Wczytaj kopię” dodaje profile z pliku do obecnych albo zastępuje wszystkie (po potwierdzeniu).
Kopia działa także bez sparowanego ekspresu.

W trybie symulacji są tu też dwa przełączniki: [kreatora konfiguracji ekspresu](#kreator-konfiguracji-ekspresu)
oraz „Symulator: sparowanie z ekspresem” (patrz [Tryby symulacji](#tryby-symulacji)).

### Wszystkie funkcje API

<img src="docs/screenshots/10-advanced.jpg" alt="Wszystkie funkcje" width="260">

Konsola zawiera wszystkie 53 komendy biblioteki `jura-connect`, z wyszukiwarką i opisami.
Przyciski „Odczyt”, „Zmieniają stan” i „Niedostępne” wybierają grupę komend, a wyszukiwarka przeszukuje wszystkie grupy.
Komendy tylko do odczytu działają od razu. Komendy z grupy „Zmieniają stan” wymagają potwierdzenia.
Wynik komendy pojawia się w konsoli zadokowanej nad dolnym paskiem (dotknij jej, żeby ją rozwinąć).

### Parowanie z panelu

<img src="docs/screenshots/11-parowanie.jpg" alt="Parowanie" width="260">

Bez parowania panel prowadzi przez nie krok po kroku. Okno parowania wysuwa się od dołu.
„Szukaj w sieci” znajduje ekspres sam, a potem wystarczy kliknąć „Paruj” i nacisnąć OK na ekspresie.
Adres IP można też wpisać ręcznie.

### Kreator konfiguracji ekspresu

Kreator prowadzi od ekspresu „prosto z pudełka” do pierwszej kawy z panelu: język, sieć WiFi dla ekspresu
(przez Bluetooth), parowanie z tym komputerem i pierwszy profil domownika. Każdy krok zajmuje cały ekran,
z paskiem postępu („Krok 2 z 5: Ekspres”) i okrągłym przyciskiem „Wstecz” obok głównego przycisku.

> **Status: działa i został przetestowany.** Kreator konfiguruje ekspres przez WiFi i Bluetooth: moduł WiFi Connect V2
> przyjmuje dane sieci przez Bluetooth, a panel je przesyła i prowadzi dalej do parowania. Do prób bez ekspresu działa też
> z symulowanym modułem: we wbudowanym symulatorze (`--simulator`) i w trybie `--simulate-setup`.
> Ekspres, który już jest w sieci WiFi, można też sparować samym [oknem „Sparuj ekspres”](#parowanie-z-panelu).

#### Włączanie

<img src="docs/screenshots/19-kreator-ustawienia.jpg" alt="Kreator konfiguracji w Ustawieniach" width="260">

**Ustawienia → Kreator konfiguracji → przełącznik „Wyłączony/Włączony”.** Przełącznik jest
domyślnie wyłączony. Ustawienie dotyczy tego urządzenia (przeglądarki), więc każdy domownik włącza je u siebie.
Po włączeniu obok pojawia się przycisk „Kreator konfiguracji”, a gdy ekspres nie jest sparowany
(`--simulate-setup` albo wyłączone „Sparowanie” w symulatorze), kreator otwiera się sam po wejściu do panelu
i jest też na banerze „Ekspres niesparowany”.

#### Krok po kroku

<img src="docs/screenshots/20-kreator-witaj.jpg" alt="Kreator: powitanie" width="240"> <img src="docs/screenshots/21-kreator-ekspres.jpg" alt="Kreator: wybór ścieżki" width="240"> <img src="docs/screenshots/22-kreator-bluetooth.jpg" alt="Kreator: Bluetooth" width="240">

1. **Witaj.** Wybór języka panelu (polski, angielski, niemiecki), od razu zmienia język kreatora.
   „Pomiń, skonfiguruję później” zamyka kreator do następnego otwarcia panelu (ustawienia są nietknięte).
2. **Twój ekspres.** Dwie ścieżki:
   - **„Jest już w sieci WiFi”**: ekspres był już podłączony, np. w aplikacji J.O.E. Kreator przechodzi
     od razu do parowania (krok 6).
   - **„Nowy albo jeszcze bez WiFi”**: moduł nie zna sieci domowej, więc trzeba mu ją przekazać przez Bluetooth.

   W symulacji nad wyborem jest żółta ramka „Symulacja”, a na serwerze, który ma już parowanie, czerwone ostrzeżenie,
   że nowe parowanie zastąpi obecne.
3. **Bluetooth na komputerze z panelem.** Ekspresu szuka komputer, na którym działa serwer panelu (jego nazwa jest
   w tekście), a nie telefon, na którym się klika, więc ekspres musi stać do kilku metrów od tego komputera.
   - Ramka stanu: „Bluetooth działa” albo konkretny problem (brak paczki `bleak`, Bluetooth wyłączony, brak zgody
     systemu, brak adaptera, brak odpowiedzi) z podpowiedzią dla macOS, Windows albo Linuxa
     i przyciskiem „Sprawdź ponownie”.
   - Instrukcja, jak włączyć na ekspresie tryb łączenia z aplikacją (na E8: przycisk 0, pozycja połączenia z J.O.E.,
     potwierdzenie).
   - „Szukaj ekspresu” słucha rozgłoszeń Bluetooth przez ok. 6 s i niczego nie wysyła. Urządzenie, które wygląda
     na ekspres, jest na górze listy, wybrane i opisane „Może to być Twój ekspres”, z siłą sygnału.
     Pozostałe są zwinięte pod „Inne urządzenia w pobliżu”.
   - Gdy Bluetooth nie działa, „Dalej” prowadzi do kroku **„Najpierw WiFi w aplikacji J.O.E.”**: trzy punkty,
     jak ustawić sieć w oficjalnej aplikacji, i powrót do parowania.

<img src="docs/screenshots/23-kreator-wifi.jpg" alt="Kreator: sieć WiFi" width="240"> <img src="docs/screenshots/24-kreator-laczenie.jpg" alt="Kreator: łączenie" width="240"> <img src="docs/screenshots/25-kreator-parowanie.jpg" alt="Kreator: parowanie" width="240">

4. **Sieć WiFi dla ekspresu.**
   - Nazwa sieci jest podpowiadana z sieci komputera z panelem, jeśli system ją ujawnia (macOS zwykle ukrywa).
   - Hasło ma przycisk z okiem do podglądu. Puste hasło jest dozwolone tylko dla sieci otwartej.
   - Panel przypomina, że moduł obsługuje tylko sieci 2,4 GHz (kanały 1–11), a gdy komputer jest w sieci 5 GHz,
     pokazuje osobne ostrzeżenie.
   - Czerwona ramka „Uwaga”: błędne dane odetną moduł od sieci i pomoże dopiero reset modułu na ekspresie.
   - „Wyślij do ekspresu” działa dopiero po zaznaczeniu „Sprawdziłem nazwę i hasło sieci”.
   - Serwer sprawdza dane jeszcze raz: nazwa 1–32 bajty, hasło 8–63 znaki albo puste.
5. **Ekspres łączy się z siecią.** Trzy etapy na żywo: wysyłanie danych → ekspres łączy się z WiFi → szukanie
   ekspresu w sieci domowej. „Anuluj” przerywa w każdej chwili. Gdy ekspres nie pojawi się w sieci, kreator mówi to
   wprost i daje dwie drogi: „Popraw dane sieci” (nazwa zostaje, hasło trzeba wpisać ponownie) albo konfigurację
   w aplikacji J.O.E.
6. **Znajdź i sparuj ekspres.** Po udanym łączeniu parowanie zaczyna się samo, pod adresem znalezionym w poprzednim
   kroku. Na prawdziwym ekspresie naciskasz na nim OK, symulator potwierdza sam. Na ścieżce
   „Jest już w sieci WiFi” to ten sam widok co w oknie parowania: „Szukaj w sieci” albo adres IP i „Paruj”.
   „Wstecz” po udanym parowaniu wraca do formularza WiFi, nie do zakończonych kroków.

<img src="docs/screenshots/26-kreator-profil.jpg" alt="Kreator: pierwszy profil" width="240"> <img src="docs/screenshots/27-kreator-gotowe.jpg" alt="Kreator: gotowe" width="240">

7. **Kto pije kawę?** Imię i emoji pierwszego domownika, „Utwórz profil” albo „Później”. Jeśli profile już są,
   kreator tylko je pokazuje.
8. **Gotowe!** Podsumowanie i przycisk „Do moich kaw”. W symulatorze kreator przypomina, że panel dalej używa
   wbudowanego symulatora.

Zamknięcie okna (✕ albo Esc) w dowolnym kroku przerywa łączenie, jeśli trwa, i chowa samoczynnie otwierany kreator
do następnego otwarcia panelu.

#### Tryby symulacji

| | `python run.py --simulator` | `python run.py --simulate-setup` |
|---|---|---|
| Ekspres w panelu | wbudowany symulator, domyślnie „sparowany” (przełącznik w Ustawieniach) | brak parowania na starcie |
| Moduł WiFi | symulowany | symulowany |
| Parowanie w kreatorze | **próbne**: prawdziwy handshake z symulowanym ekspresem, nic się nie zapisuje | **prawdziwe** z symulatorem ekspresu na tym komputerze |
| Dane | `profiles.simulator.json` | `credentials.simulate.json`, `profiles.simulate.json`, `history.simulate.jsonl` (świeży start za każdym razem) |

**Przełącznik sparowania (tylko `--simulator`).** W Ustawieniach jest przełącznik „Symulator: sparowanie z ekspresem”.
Po wyłączeniu panel zachowuje się jak przed sparowaniem: baner, okno parowania i kreator konfiguracji, a parzenie
i odczyty proszą o parowanie. „Szukaj w sieci” znajduje wtedy sam wbudowany symulator, więc można go sparować ponownie
(próbne parowanie, nic się nie zapisuje) i panel wraca do stanu „sparowany”. Stan przełącznika jest tylko w pamięci serwera,
więc po restarcie znów jest „sparowany”. Poza symulatorem serwer odrzuca to żądanie (`404`), a w trakcie parzenia
odpowiada `409`.

Symulator nigdy nie paruje się z adresem spoza tego komputera, więc prawdziwy ekspres w sieci nie dostanie prośby
o parowanie. `--simulate-setup` ma warianty błędów do testów: `join-fail` (ekspres nie pojawia się w sieci)
i `no-bluetooth` (Bluetooth wyłączony). Bez `--store` i `--data` tryb nie dotyka prawdziwego parowania ani profili.

#### Hasło WiFi

Hasło idzie tylko do modułu. Panel nie zapisuje go w plikach, logach, historii zadań,
odpowiedziach API ani w pamięci przeglądarki, a po powrocie do formularza pole hasła jest puste.

#### Co dalej

Przesyłanie danych WiFi przez Bluetooth działa i zostało przetestowane. Skan Bluetooth jest tylko do odczytu i działa
w osobnym procesie (opcjonalna paczka `bleak` z `requirements-ble.txt`, launcher instaluje ją sam).
`tools/ble_recon.py` zostaje narzędziem do rozpoznawania modułu (skan, porównanie dwóch skanów, lista usług GATT; tylko odczyt).

### Telefon

<img src="docs/screenshots/16-mobile-opcje-kawy.jpg" alt="Opcje kawy na telefonie" width="240"> <img src="web/icons/icon-192.png" alt="Ikona skrótu na ekranie początkowym" width="120">

Panel ma jeden układ, zrobiony pod telefon, na każdej szerokości ekranu. Zakładki są w pasku przypiętym do dołu:
Moje kawy, Ekspres, Statystyki i „Więcej” (Konserwacja, Ustawienia, Wszystkie funkcje). Menu ekspresu to przełącznik
na górze zakładki „Moje kawy”. Wybór profilu mieści się na jednym ekranie, a kawy są kartami po dwie w rzędzie.
Opcje kawy („⋯”), potwierdzenie parzenia i parowanie wysuwają się od dołu ekranu, a edytor i kreatory zajmują cały ekran.
Na komputerze ten sam układ stoi w jednej kolumnie o szerokości telefonu.

Dzięki temu kawę można zaparzyć z kanapy.
Wystarczy otworzyć adres z sekcji [Uruchomienie](#uruchomienie) w przeglądarce telefonu w tej samej sieci WiFi.
Panel można dodać do ekranu początkowego: w Safari albo Chrome na iPhonie „Udostępnij” → „Do ekranu początkowego”,
w Chrome na Androidzie „Dodaj do ekranu głównego”. Skrót ma ikonę z filiżanką na bursztynowym tle, w stylu panelu (`web/icons/apple-touch-icon.png`, 180 × 180 px), a przy otwarciu
panel pokazuje krótką animację parującej filiżanki. Jeśli skrót był dodany wcześniej, usuń go i dodaj ponownie,
bo telefon zapamiętuje starą ikonę.

Interfejs jest przygotowany do konwersji na aplikację natywną iOS i Android (opakowanie w WebView): to wyłącznie mobilne SPA
bez frameworka i CDN, z manifestem PWA, które rozmawia z serwerem przez osobne API JSON. Logika połączenia z ekspresem
(`jura-connect`) zostaje po stronie serwera.

### Wersje językowe

<img src="docs/screenshots/en/18-mobile-language.jpg" alt="Wybór języka panelu" width="240"> <img src="docs/screenshots/en/12-mobile.jpg" alt="Panel po angielsku" width="240">

Panel ma trzy języki: **polski**, **angielski** i **niemiecki**. Przy pierwszym otwarciu wybiera język przeglądarki
(inny niż te trzy daje polski). Zmienia się go w **Ustawieniach → Język panelu**, bez przeładowania strony.
Wybór zapisuje się na danym urządzeniu, więc każdy domownik może mieć na swoim telefonie inny język.
Tłumaczone są też nazwy napojów wszystkich ekspresów z modułem V2, komunikaty i stany ekspresu oraz komunikaty serwera.
Nie są tłumaczone treści wpisane przez domowników (imiona, nazwy kaw, notatki) ani opisy komend biblioteki
w „Wszystkich funkcjach” (zostają po angielsku). Język wyświetlacza ekspresu to osobne ustawienie ekspresu.

Słowniki są w `web/js/locales/` (`pl.js`, `en.js`, `de.js`). `python tools/check_locales.py` sprawdza,
czy każdy słownik ma te same klucze i te same zmienne (`{name}`) co polski.

## Uruchomienie

Wystarczy Python ≥ 3.11. Resztę launcher zrobi sam na **macOS, Linuksie i Windows**.
Serwer może działać na dowolnym komputerze w domowej sieci: PC, Macu albo Raspberry Pi (Linux).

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
   Potem, osobno, opcjonalną obsługę Bluetooth z `requirements-ble.txt` (`bleak`). Błąd tej instalacji tylko wypisuje
   uwagę: panel startuje bez Bluetooth, a launcher spróbuje ponownie po 24 h albo po zmianie pliku.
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

1. Kliknij „Sparuj ekspres” (baner albo dowolny widok wymagający ekspresu).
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
requirements-ble.txt opcjonalnie bleak (Bluetooth w kreatorze konfiguracji)
run.sh / run.bat     nakładki uruchamiające run.py na macOS/Linux i Windows
tools/check_locales.py  kompletność słowników (klucze, zmienne, liczba mnoga)
docs/screenshots/    zrzuty ekranu do README (symulator)
web/                 SPA bez frameworka i bez CDN (działa offline)
  icons/             ikona panelu (icon.svg) i jej wersje PNG dla iPhone'a, Androida i przeglądarki
  fonts/             czcionki Inter i Space Grotesk (licencja OFL, teksty licencji obok), serwowane lokalnie
  js/app.js          widoki, edytor, parzenie, statystyki, kreatory (konfiguracji i konserwacji), konsola
  js/drinks.js       parametryczne ilustracje SVG napojów (nazwy wszystkich napojów ekspresów V2)
  js/i18n.js         nazwy alertów, stanów, ustawień i procesów (przez słowniki)
  js/tr.js           tłumaczenia: tr(), liczba mnoga, daty, wybór języka
  js/locales/        słowniki pl.js, en.js, de.js
server/
  app.py             serwer HTTP (stdlib), API JSON, statyczne pliki
  messages.py        kody komunikatów dla panelu (code + params) i ich polskie teksty
  gateway.py         JEDNO połączenie z modułem, kolejka, zadania parzenia
  provision.py       kreator: stan Bluetooth, skan, zadanie konfiguracji WiFi, symulowany moduł
  ble_probe.py       skan Bluetooth tylko do odczytu, uruchamiany w osobnym procesie
  profiles.py        profile + kawy w data/profiles.json (zapis atomowy), kolejność, kopia zapasowa
  history.py         historia parzeń w data/history.jsonl (jedna linia JSON na parzenie)
  meter.py           komunikaty ekspresu, prognoza konserwacji i szacunek ziaren (data/alerts.jsonl, wear.jsonl, beans.json)
  backup.py          dzienna kopia zapasowa data/ do data/backups/*.zip (14 ostatnich)
```

**Dlaczego „gateway”:** moduł WiFi Connect przyjmuje tylko jedno połączenie i zrywa szybkie,
kolejne połączenia (`Connection reset by peer`). Serwer trzyma więc jedno połączenie, szereguje
komendy i rozłącza się po 20 s bezczynności, żeby aplikacja J.O.E. w telefonie też mogła się
połączyć. W trakcie parzenia inne komendy dostają `409` (ekspres zajęty).

**Komunikaty serwera:** błędy i komunikaty zadań mają obok polskiego tekstu `code` i `params`
(np. `{"error": "…", "code": "busy_job", "params": {"title": "Latte"}}`). Panel tłumaczy znane kody,
a resztę, np. angielskie błędy biblioteki, pokazuje bez zmian.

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
- Hasło WiFi z kreatora idzie z żądania prosto do modułu. Serwer go nie zapisuje,
  nie loguje, nie trzyma w zadaniu i nie zwraca w API. Panel działa po HTTP, więc hasło wpisane na telefonie
  przechodzi przez sieć domową otwartym tekstem; wysyłka wymaga `confirm: true`.
- Skan Bluetooth tylko słucha rozgłoszeń. Działa w osobnym procesie, więc odmowa uprawnień przez system
  nie wyłączy serwera.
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
| Odczyt stanu, liczników, statystyk, ustawień | ✅ sprawdzone na E8 (ED) |
| Inne ekspresy z WiFi Connect V2 | ⚠️ profile z biblioteki, sprawdzone tylko na symulatorze (np. X4, S8) |
| Parzenie bez opcji dodatkowych | ✅ przetestowane na E8 (ED), w bibliotece także na S8/E6 |
| Opcje Lightbrew / Sweet foam | ✅ działają, przetestowane (symulator odrzuca 17-bajtowy przepis E8) |
| Parametr „przerwa mleko → kawa” | ✅ działa, przetestowany |
| Interaktywne kroki procesów (kreator konserwacji) | ✅ działają, przetestowane |
| PMode, timer, języki ekspresu | ⚠️ eksperymentalne, testowane tylko na symulatorze |
| Prognoza konserwacji, zapas ziaren | ⚠️ szacunki; sprawdzone na symulatorze i testami z atrapą. Symulator nie zwiększa liczników napojów, więc odejmowanie ziaren po parzeniu sprawdzi dopiero prawdziwy ekspres |
| Ostatnie komunikaty, Cofnij, kopie automatyczne | ✅ sprawdzone na symulatorze |
| Kawa na później (parzenie przez serwer panelu) | ⚠️ sprawdzone na symulatorze; samo parzenie jest tym samym poleceniem, co „Parz” |
| Timer ekspresu (`coffee-timer`) | ⚠️ eksperymentalne, tylko w „Wszystkich funkcjach”, sprawdzone tylko na symulatorze |
| Parowanie z panelu (przycisk „Sparuj ekspres”) | ✅ działa, przetestowane |
| Kreator konfiguracji (WiFi i Bluetooth) | ✅ działa, przetestowany (włączany w Ustawieniach) |
| Przesłanie danych WiFi przez Bluetooth | ✅ działa, przetestowane |
| Rozpoznawanie modelu przy parowaniu | ✅ działa, przetestowane |
| Słowniki językowe panelu (PL, EN, DE) | ✅ są |
| `language-download` | ❌ celowo niedostępne w panelu (wymaga pliku S-record) |
| Aktualizacja firmware modułu (OTA) | ❌ pominięta, bo grozi trwałym uszkodzeniem modułu |

## Testy

Aplikacja była testowana end-to-end w headless Chrome na wbudowanym symulatorze:
profile, edytor, zapis, parzenie (sukces, odrzucenie przepisu, anulowanie), komendy niszczące
z potwierdzeniem i widok mobilny 390 px.
Parowanie z panelu przetestowano na symulatorze: start bez poświadczeń, sparowanie, anulowanie,
restart z zapisanymi poświadczeniami. Układ sprawdzono pod kątem przepełnień przy 1440, 1180, 1000, 820, 390 i 360 px. Na prawdziwym ekspresie wykonano wtedy wyłącznie odczyty. Później autor przetestował na nim także parzenie (w tym opcje Lightbrew i Sweet foam oraz przerwę mleko → kawa), parowanie z panelu, rozpoznawanie modelu, interaktywne kroki konserwacji oraz konfigurację WiFi i Bluetooth.

Dolny pasek, statystyki, kreator konserwacji, link do kawy, duplikowanie, kolejność i import kopii sprawdzono
na symulatorze w Chrome przy 1280, 1024, 820, 390, 375 i 360 px, także w trybie bez parowania.

Kreator konfiguracji (w trybie symulacji) sprawdzono w Chrome na serwerze bez parowania, po polsku, angielsku i niemiecku,
przy 1280, 390 i 360 px: samoczynne otwarcie, zmiana języka w kreatorze, „Pomiń” i zamknięcie (kreator wraca
dopiero w nowej sesji), wejście z banera i z Ustawień, nieudane parowanie z „Spróbuj ponownie”,
udane parowanie (odpowiedź serwera symulowana w teście) i założenie pierwszego profilu.

We wcześniejszej wersji na prawdziwym serwerze (z `bleak` i bez) kreatora nie było w żadnym widoku, a jego API odpowiadało
`setup_disabled`. We wbudowanym symulatorze sprawdzono przełącznik w Ustawieniach i pełną ścieżkę z próbnym parowaniem.
Kroki Bluetooth i WiFi sprawdzono w Chrome po polsku, angielsku i niemiecku (1280, 390 i 360 px):
pełna ścieżka na symulowanym module aż do prawdziwego parowania z symulatorem ekspresu, ekspres niepojawiający się
w sieci, anulowanie w trakcie łączenia, za krótkie hasło, wyłączony Bluetooth, brak paczki `bleak` i prawdziwy Bluetooth
na tym Macu (Bluetooth nie odpowiedział, najpewniej z braku zgody systemu: komunikat i wskazówka). Hasło testowe nie pojawiło się w logu serwera, w plikach danych,
w `/api/jobs`, `/api/gateway`, `/api/setup/status` ani w pamięci przeglądarki.

Wpisy w tej sekcji o układzie, szerokościach ekranu i zrzutach (także w części o wersjach językowych) dotyczą
poprzedniego układu z paskiem bocznym. Nowy układ, tylko mobilny, i przełącznik sparowania sprawdzono w Chrome
na wbudowanym symulatorze: wszystkie widoki przy 390 px, a przy 1280 px Moje kawy, edytor, potwierdzenie parzenia,
okno parowania, kreator konserwacji, pierwszy krok kreatora konfiguracji i „Wszystkie funkcje”.
Sprawdzono: edytor (pasek mocy), potwierdzenie
parzenia (przycisk nieaktywny do zaznaczenia pola), parzenie z postępem, kreator konserwacji, ustawienia z panelem opcji
i potwierdzeniem zapisu, „Wszystkie funkcje” z filtrami i konsolą, okno parowania oraz kreator konfiguracji od początku
do końca (z parowaniem). Przełącznik sparowania sprawdzono przez API: wyłączenie, ponowne parowanie przez „Szukaj w sieci”,
parzenie i odczyt po nim, `409` w trakcie parzenia i `404` poza symulatorem (`--simulate-setup`).
**Nie sprawdzono** dodawania skrótu na ekranie początkowym iPhone'a (Chrome ani Safari) ani Safari na iOS w ogóle.

Funkcje z grudnia 2026 (zwykła kawa o tej porze, sygnał „Kawa gotowa”, „Ten tydzień” i CSV, kawa na później) sprawdzono na symulatorze w Chrome przy 390 i 360 px po polsku, angielsku i niemiecku, bez poziomego przewijania. Sprawdzono: podpowiedź z zasianej historii, sygnał tylko po udanym parzeniu (nie po przerwanym, nic przy wyłączonym dźwięku), plik CSV z BOM UTF-8, liczby tygodnia z ręcznym przeliczeniem oraz kawę na później: `POST /api/schedule` odrzuca brak potwierdzenia, termin krótszy niż minuta lub dalszy niż 30 dni i nieznane opcje; plan zapisuje się na dysku, widać go w `/api/gateway`, odwołanie działa, a plan na za 70 s serwer zaparzył sam i zapisał w historii. Ekspres zajęty (ponowna próba), plan spóźniony ponad 10 minut i brak parowania sprawdzono testem z atrapą ekspresu. Okno wyboru dnia i godziny sprawdzono przy 390, 360 i 320 px. **Nie sprawdzono** kawy na później na prawdziwym ekspresie, Safari na iPhonie (pola daty i godziny) ani dźwięku na iPhonie.

Funkcje z trzeciej rundy (Cofnij, kopie automatyczne, ostatnie komunikaty, prognoza konserwacji, zapas ziaren) sprawdzono testami jednostkowymi: prognoza z syntetycznych odczytów i restart po wykonanej konserwacji, odejmowanie ziaren i nowa linia bazowa po cofnięciu liczników, zapis zmian komunikatów, tworzenie, przycinanie do 14 i odczyt kopii, przywracanie kawy i profilu z wykrywaniem konfliktu. Odczyt po parzeniu i reakcję na „Brak ziaren” sprawdzono z atrapą ekspresu. Na symulatorze przez API: odmowy (zła waga, brak potwierdzenia przywrócenia, brak nagłówka, nieznana kopia), pobranie i przywrócenie kopii. W Chrome przy 390 i 360 px po polsku, angielsku i niemiecku, bez poziomego przewijania: żetony na Moje kawy, prognoza i ziarna na Ekspresie, uzupełnienie i korekta ziaren, usunięcie kawy i profilu z „Cofnij”, kopie w Ustawieniach. **Nie sprawdzono** na prawdziwym E8: odejmowania ziaren z liczników i trafności obu szacunków.

Wersje językowe sprawdzono na symulatorze w Chrome:

- Polski wygląda tak samo jak przed tłumaczeniem (porównanie tekstu wszystkich widoków i okien przy 1280 i 360 px).
- Angielski i niemiecki przy 1280, 390 i 360 px: bez polskich tekstów, bez surowych kluczy i bez poziomego przewijania.
- Zmiana języka działa bez przeładowania i zostaje po odświeżeniu.
- Parzenie i błędy serwera pokazują komunikaty w wybranym języku.
- Nazwy napojów sprawdzono na profilach S8 (EF1091) i X4 (EF1105).

Launcher (`run.py`) sprawdzono na macOS: start bez `.venv`, ponowna instalacja po zmianie `requirements.txt`,
odbudowa uszkodzonego `.venv` i start ze starszego Pythona 3.9 (launcher sam znalazł 3.14).
Serwer uruchomiono z konsolą w kodowaniu `cp1252`, takim jak na Windows. Wcześniej wywracał się na znaku ☕, teraz startuje poprawnie.
Ścieżki dla Linuksa i Windows (`run.bat`, `.venv\Scripts`, `py -3.x`, adresy przez `getaddrinfo`) są napisane według dokumentacji,
ale **nie były jeszcze uruchomione na tych systemach**.
