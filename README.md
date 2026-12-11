# OpenJura ☕ A local panel for JURA coffee machines

A web app that runs on your home network and controls JURA coffee machines with the **WiFi Connect V2** module
(TCP 51515). It works in any browser, on a phone or a computer, and needs no account and no cloud.
It is built on the [`jura-connect`](https://pypi.org/project/jura-connect/) library, whose protocol was
reverse-engineered from the J.O.E. app.

🇬🇧 English · 🇵🇱 [Polska wersja](README.pl.md)

> [!NOTE]
> OpenJura is an independent hobby project. It is not made, endorsed or supported by JURA.
> “JURA” and “J.O.E.” are JURA's names. Tested on a **JURA E8 (ED)**; other machines with WiFi Connect V2
> use profiles from the library ([list](#-supported-machines)).

## Contents

- [OpenJura and J.O.E. compared](#-openjura-and-joe-compared)
- [Quick start](#-quick-start)
- [Features](#-features)
- [Supported machines](#-supported-machines)
- [Architecture](#-architecture)
- [Security](#-security)
- [What is verified](#-what-is-verified)

## 🆚 OpenJura and J.O.E. compared

J.O.E. is JURA's official phone app. OpenJura does not replace it: the machine is still set up and updated in J.O.E.,
and both can be used side by side (the panel releases the WiFi module after 20 s of inactivity).
The J.O.E. column lists only what JURA's App Store description says. “Not listed” means the description does not
mention it, **not** that the app cannot do it.

| | OpenJura | J.O.E. |
|---|---|---|
| **Where it runs** | 🌐 any browser on the home network (iPhone, Android, computer); a computer at home runs the server | 📱 native iOS and Android app |
| **Account / cloud** | 🚫 none, all data stays on your computer | 👤 J.O.E. account for the extended Cockpit |
| **Machines** | ✅ Smart Connect (Bluetooth) and WiFi Connect | ✅ Smart Connect (Bluetooth) and WiFi Connect |
| **Machine setup, e-store, manuals and videos** | ➖ left to J.O.E. (module firmware updates are deliberately left out) | ✅ |
| **Drink settings** (strength, water, temperature, foam) | ✅ with a live drink illustration | ✅ |
| **Favourites / saved coffees** | ✅ | ✅ |
| **Group / guest order** | ✅ | ✅ |
| **Statistics and maintenance status** | ✅ | ✅ Cockpit |
| **Maintenance reminders** | ✅ in the panel: tab badges and chips (no push notifications) | ✅ push notifications |
| **Siri / Apple Watch** | ➖ a link per coffee for an iPhone Shortcut or an NFC sticker | ✅ |
| **Profiles for each household member** with their own coffees and statistics | ✅ | not listed |
| **“Usual at this time”** suggestion | ✅ | not listed |
| **Coffee for later** | ✅ up to 30 days ahead, cancellable, brewed by the panel server | machine timer up to 16 h (the `coffee-timer` command comes from J.O.E.) |
| **Maintenance forecast** (“cleaning in about 4 days”) | ✅ estimate | not listed |
| **Beans left** (“beans for about 5 days”) | ✅ estimate | not listed |
| **Log of machine messages** (“No beans”, “Empty the tray”) | ✅ | not listed |
| **“Coffee ready” signal** (sound, vibration) | ✅ | not listed |
| **History export to CSV**, daily automatic backups | ✅ | not listed |
| **All 53 library commands** in a console | ✅ | not listed |
| **Panel languages** | 🇵🇱 🇬🇧 🇩🇪 | not listed |
| **Source code** | 📖 in this repository | not published |

Source for the J.O.E. column: [J.O.E. on the App Store](https://apps.apple.com/us/app/joe-r/id1364370646) and
JURA's app description, as of December 2026.

## 🚀 Quick start

You need **Python ≥ 3.11**. The launcher does the rest on **macOS, Linux and Windows**: it creates `.venv`,
installs the packages and starts the server. The server can run on any computer on the home network:
a PC, a Mac or a Raspberry Pi.

**1. Start the panel**

```bash
# macOS / Linux
./run.sh                       # real machine (credentials “JuraE8” from jura-connect)
./run.sh --simulator           # built-in simulator: nothing reaches a machine, ideal for a first look
./run.sh pair 192.168.68.113   # pair again (press OK on the machine)
```

```bat
:: Windows (CMD, PowerShell or a double-click on run.bat)
run.bat
run.bat --simulator
```

On any system `python run.py --simulator` works too.

**2. Open it.** At start-up the server prints the addresses (the console output is in Polish):

```
☕  Jura panel (ekspres 192.168.68.113)
   Port: 8765
   Na tym komputerze: http://localhost:8765
   Z innych urządzeń w tej samej sieci:
     http://192.168.68.112:8765   (en0)
```

Open the second address on your phone (same WiFi). To get an app icon: “Share” → “Add to Home Screen” on iPhone,
“Add to Home screen” in Chrome on Android.

**3. Pair the machine** (once per computer):

1. Tap **“Pair machine”** (the banner or any view that needs the machine).
2. **“Search the network”** finds the machine with the same UDP broadcast J.O.E. uses. You can also type its IP address.
3. Tap **“Pair”** and press **OK** on the machine's display within 120 s.

The credentials are saved in jura-connect's `credentials.json` (permissions 0600), and the panel switches to the
machine without a restart. Re-pairing, e.g. after an IP change or a `WRONG_HASH` error, is in **Settings → Pairing**.
Profiles and coffees can be set up before pairing; brewing, status and settings need it.

<details>
<summary><b>Options, firewall and what the launcher does</b></summary>

**Options**

| Option | What it does |
|---|---|
| `--port 9000` | changes the port (default 8765) |
| `--host 127.0.0.1` | limits access to this computer |
| `--host 192.168.68.112` | listens on one interface only |
| `--simulator` | built-in machine simulator |
| `--simulate-setup [ok\|no-bluetooth\|join-fail]` | simulated WiFi module for the setup wizard |
| `--machine JuraE8` | entry name in `credentials.json` |
| `--machine-type EF1120` | machine profile (simulator and new pairing) |
| `--store <credentials.json>` | path to jura-connect's credentials |
| `--data <directory>` | where profiles, history and the other data files live |

On Windows pass the same options to `run.bat`, e.g. `run.bat --simulator --port 9000`.

**Firewall.** On first start the system may ask about incoming connections. Allow them so the panel opens from a phone:

- **macOS**: “Do you want the application Python to accept incoming network connections?” → “Allow”.
- **Windows**: Windows Defender Firewall asks about Python. Tick **private networks** → “Allow”.
  The home network must use the “Private” profile, not “Public”.
- **Linux**: if `ufw` or `firewalld` runs, open the port, e.g. `sudo ufw allow 8765/tcp`.

**What the launcher (`run.py`) does**

1. Detects the system and architecture and prints them.
2. Looks for Python ≥ 3.11: the one it was started with, then `py -3.14` … `py -3.11` on Windows,
   `python3.14` … `python3.11` on Linux, and on macOS also Homebrew (`/opt/homebrew`, `/usr/local`) and the python.org installer.
3. Creates `.venv` with the right layout (`.venv/bin` or `.venv\Scripts`); a broken `.venv` or one copied from
   another system is recreated.
4. Installs `requirements.txt`, again whenever the file changes. Then, separately, the optional Bluetooth support
   from `requirements-ble.txt` (`bleak`). If that fails the panel starts without Bluetooth, and the launcher tries
   again after 24 h or when the file changes.
5. Starts the server with UTF-8 on the console, so Polish characters and ☕ do not crash it on Windows.

The launcher does not install Python or system packages. When something is missing it prints the command:

| System | No Python 3.11+ | Notes |
|---|---|---|
| macOS | `brew install python@3.13` | The system `python3` (3.9) can start the launcher, which then finds a newer Python. |
| Linux (Debian/Ubuntu) | `sudo apt install python3 python3-venv` | Without `python3.X-venv` there is no `.venv`; the launcher prints the exact package name. |
| Linux (Fedora/Arch/openSUSE) | `dnf` / `pacman` / `zypper` | The package manager is read from `/etc/os-release`. |
| Windows | `winget install -e --id Python.Python.3.13` | Or the python.org installer with the “py launcher”. `run.bat` skips the Microsoft Store `python` stub. |

</details>

## ✨ Features

All screenshots come from the built-in simulator (`--simulator`) with the test profiles **Radek**, **Gosia** and
**Zuzia** and a sample brew history. The panel is a phone app: on a computer it shows the same layout in one
phone-width column. “SIMULATOR” in the header and the pairing switch in Settings appear only in simulation.
The coffee names come from the Polish test profiles.

### 👥 Profiles and coffees

<table>
<tr>
<td><img src="docs/screenshots/en/01-profile.jpg" alt="Profile picker" width="240"></td>
<td><img src="docs/screenshots/en/02-my-coffees.jpg" alt="My coffees" width="240"></td>
<td><img src="docs/screenshots/en/16-mobile-coffee-options.jpg" alt="Coffee options" width="240"></td>
</tr>
</table>

- **Who's having coffee?** Each household member has a profile with an emoji, a colour and a brew count.
  The browser remembers the choice, so on a phone you pick it once. Tap the name in the header to edit or switch profiles.
- **My coffees** are the saved drinks of that person: illustration, name, brew count and a summary of the parameters.
  One tap on **“Brew”**. The switch at the top leads to the **machine menu**.
- **Usual at this time** 🕗: if someone drank the same coffee at least 3 times in the last 30 days within
  ±90 minutes of now, it is offered at the top. Otherwise the top card is the last coffee with **“Again”**.
- **The “⋯” menu**: add to order, edit, duplicate, copy to another profile, move earlier or later, shortcut link,
  schedule for later, delete.
- **Shortcut link** (`#/brew/<profile>/<coffee>`) opens the brew confirmation of that coffee. Use it in the iPhone
  Shortcuts app (“Open URLs”) or on an NFC sticker by the machine. The confirmation stays, so the link alone brews nothing.
- **Undo** ↩️: a deleted coffee or profile can be restored for 6 s from the notification, in the same place and
  with its counters.

### ☕ Editor, menu and brewing

<table>
<tr>
<td><img src="docs/screenshots/en/03-editor.jpg" alt="Coffee editor" width="240"></td>
<td><img src="docs/screenshots/en/04-confirm.jpg" alt="Brew confirmation" width="240"></td>
<td><img src="docs/screenshots/en/05-brewing.jpg" alt="Brewing" width="240"></td>
</tr>
<tr>
<td><img src="docs/screenshots/en/06-menu.jpg" alt="Machine menu" width="240"></td>
<td><img src="docs/screenshots/en/34-undo.jpg" alt="Undo after delete" width="240"></td>
<td></td>
</tr>
</table>

- **Editor** with a live preview: pick a drink from the machine's menu, then set strength (ten bars), water,
  temperature, milk foam and options. The SVG illustration changes with the parameters. Ranges come from the
  machine profile (E8, EF1120 in the screenshots). Lightbrew, Sweet foam and the milk → coffee pause work.
- **Machine menu**: every drink of your machine (12 on the E8). Brew with the defaults or **“Adjust”** and save to your profile.
- **Confirmation** 🛡️: every brew needs it. The sheet shows the recipe, the machine it goes to and warnings such as
  “No beans”. “Brew now” stays disabled until you tick “I understand and confirm”.
- **Brewing with progress** from the machine's `@TV:` frames: percent and the current step. **“Stop”** sends `@TG:FF`.
- **Coffee ready** 🔔: a short chime, vibration (Android only) and “☕ Ready” in the tab title when a brew finishes.
  Switched on per device in Settings.

### 🗓️ Coffee for later and guest orders

<table>
<tr>
<td><img src="docs/screenshots/en/28-coffee-for-later.jpg" alt="Coffee for later" width="240"></td>
<td><img src="docs/screenshots/en/29-guest-order.jpg" alt="Guest order" width="240"></td>
</tr>
</table>

- **Coffee for later**: pick a day and time (1 minute to 30 days ahead; presets “in 30 min”, “in 1 h”,
  “tomorrow 7:00”) and the panel server brews the coffee at that moment with the ordinary brew command, Lightbrew and
  Sweet foam included. Every device sees the plans as a banner on My coffees and can cancel them there.
  ⚠️ The computer running the panel must be on. A plan more than 10 minutes late (server off, machine busy) is skipped
  and recorded in the history as failed. Plans live in `data/schedule.json`.
- **Guest order**: collect coffees from the menu and from household members, with a −/＋ count and the guest's name.
  Start once and the panel brews them one after another, asking before each next one whether a cup is in place.

### 🔧 Machine, maintenance, beans

<table>
<tr>
<td><img src="docs/screenshots/en/07-machine.jpg" alt="Machine status" width="240"></td>
<td><img src="docs/screenshots/en/30-machine-forecast.jpg" alt="Forecast and beans" width="240"></td>
<td><img src="docs/screenshots/en/35-recent-messages.jpg" alt="Recent messages" width="240"></td>
</tr>
<tr>
<td><img src="docs/screenshots/en/08-maintenance.jpg" alt="Maintenance" width="240"></td>
<td><img src="docs/screenshots/en/17-mobile-maintenance-wizard.jpg" alt="Maintenance guide" width="240"></td>
<td></td>
</tr>
</table>

- **Machine status**: messages (“No beans”, “Cleaning needed”), maintenance wear for cleaning, filter and descaling,
  counters and drink statistics. The number of messages shows on the “Machine” tab (red for water, beans and similar,
  yellow for maintenance). **Quick actions** lock or unlock the machine panel, stop the current step, restart the WiFi
  module or put the machine to standby.
- **Maintenance forecast** (estimate) 📈: “Cleaning in about 4 days”, “Descaling in about 105 days”, from how fast wear
  rose over the last 14 days. It appears after at least 2 days of readings. With less than 3 days left a chip shows on
  My coffees. Data in `data/wear.jsonl`.
- **Beans left** (estimate) 🫘: after “I refilled the beans” (250 / 500 / 1000 g or another weight) the panel takes
  grams off for every coffee, including ones started on the machine itself, from the product counters. When the
  machine reports “No beans” the estimate drops to zero. Grams per drink are an approximation (the machine does not
  report them), so there is a “grind less / more” correction from −20% to +30%. Data in `data/beans.json`.
- **Recent messages**: when e.g. “No beans” or “Empty the drip tray” appeared and cleared (`data/alerts.jsonl`).
- The panel refreshes the machine status in the background (at most every ~2 minutes) only while a connection is
  already open, so it never takes the module away from the J.O.E. app.
- **Maintenance** 🧽: cleaning, descaling, filter change, milk rinse and milk system cleaning, started remotely.
  The process the machine asks for is on top. After the start a full-screen guide shows the current step in large type
  (“Empty the drip tray”, “Insert a tablet”), a checklist and **“Done, next”** when the machine waits for you.
  Closing it does not stop the process; “Follow the running process” brings it back. The interactive steps work and were tested.

### 📊 Statistics

<table>
<tr>
<td><img src="docs/screenshots/en/14-statistics.jpg" alt="Statistics" width="240"></td>
<td><img src="docs/screenshots/en/31-statistics-week.jpg" alt="This week and machine upkeep" width="240"></td>
</tr>
</table>

- Coffees brewed from the panel: today, 7 days, 30 days and total; who drinks how much; favourite coffees with the
  emoji of the people who drink them; brewing hours; recent brews with their result (done, stopped, error).
  Range: 7 days, 30 days or everything.
- **This week** against the previous 7 days: count, change, favourite coffee and who drank the most.
- **Machine upkeep**: water refills, grounds and tray emptied, beans over the last 7 days.
- **CSV export** of the history (UTF-8 with BOM; `;` as the separator in Polish and German, `,` in English). History lives in `data/history.jsonl`.

### ⚙️ Settings and backups

<table>
<tr>
<td><img src="docs/screenshots/en/09-settings.jpg" alt="Settings" width="240"></td>
<td><img src="docs/screenshots/en/32-settings-signal.jpg" alt="Coffee ready signal" width="240"></td>
<td><img src="docs/screenshots/en/33-backups.jpg" alt="Backups" width="240"></td>
</tr>
</table>

- **Panel language**: Polish, English or German, chosen per device, without a reload.
- **Coffee ready** signal: sound and vibration, per device.
- **Machine settings**: water hardness, auto off, display language, units, brewing mode and quality assistant.
  Each change asks for confirmation before it is written to the machine. The WiFi module and re-pairing are here too.
- **Profile backup** 💾: “Download backup” saves profiles and coffees to JSON; “Load backup” adds them or replaces
  all (after confirmation). Works without a paired machine.
- **Automatic backups**: once a day the server saves profiles, history, plans, beans and messages to
  `data/backups/YYYY-MM-DD.zip` and keeps the last 14. Each can be downloaded or restored (the server makes
  today's backup before restoring).

### 🧪 All API functions

<img src="docs/screenshots/en/10-advanced.jpg" alt="All functions" width="240">

A console with all 53 commands of `jura-connect`, generated from its registry, with search and descriptions.
The “Read”, “Change state” and “Unavailable” pills pick a group. Read-only commands run at once; the others need
confirmation. The result appears in a console docked above the bottom bar.

### 📶 Pairing and the setup wizard

<table>
<tr>
<td><img src="docs/screenshots/en/11-pairing.jpg" alt="Pairing" width="240"></td>
<td><img src="docs/screenshots/en/19-wizard-settings.jpg" alt="Setup wizard in Settings" width="240"></td>
<td><img src="docs/screenshots/en/20-wizard-welcome.jpg" alt="Wizard: welcome" width="240"></td>
</tr>
</table>

- **Pairing** from the panel, see [Quick start](#-quick-start). The model is detected when pairing: the panel asks
  the module for the article number and picks the machine profile from the J.O.E. catalogue in `jura-connect`.
  If it cannot, it stays with the E8 (EF1120) or the one given in `--machine-type`.
- **Setup wizard** (switched on in **Settings → Setup wizard**, off by default, per device): from a machine
  “straight out of the box” to the first coffee: language, the machine's WiFi network over Bluetooth, pairing and
  a first profile. Status: it works and has been tested.

<details>
<summary><b>The setup wizard step by step</b></summary>

<table>
<tr>
<td><img src="docs/screenshots/en/21-wizard-machine.jpg" alt="Wizard: choose a path" width="200"></td>
<td><img src="docs/screenshots/en/22-wizard-bluetooth.jpg" alt="Wizard: Bluetooth" width="200"></td>
<td><img src="docs/screenshots/en/23-wizard-wifi.jpg" alt="Wizard: WiFi network" width="200"></td>
</tr>
<tr>
<td><img src="docs/screenshots/en/24-wizard-joining.jpg" alt="Wizard: joining" width="200"></td>
<td><img src="docs/screenshots/en/25-wizard-pairing.jpg" alt="Wizard: pairing" width="200"></td>
<td><img src="docs/screenshots/en/26-wizard-profile.jpg" alt="Wizard: first profile" width="200"></td>
</tr>
<tr>
<td><img src="docs/screenshots/en/27-wizard-done.jpg" alt="Wizard: done" width="200"></td>
<td></td>
<td></td>
</tr>
</table>

Every step fills the screen, with a progress bar (“Step 2 of 5: Machine”) and a round Back button beside the main button.
Once switched on, a “Setup wizard” button appears in Settings, and when the machine is not paired the wizard opens by
itself and is also on the “Machine not paired” banner.

1. **Welcome.** Pick the panel language; the wizard switches at once. “Skip, set up later” closes it until the panel
   is opened again.
2. **Your machine.** “It is already on WiFi” goes straight to pairing (step 6). “New, or not on WiFi yet” sends the
   home network to the module over Bluetooth. On a server that is already paired a red warning says a new pairing
   replaces the current one.
3. **Bluetooth on the panel's computer.** The machine is searched for by the computer running the server, not by the
   phone, so it must be within a few metres of that computer. A status box says “Bluetooth works” or names the problem
   (no `bleak`, Bluetooth off, no permission, no adapter) with a hint for macOS, Windows or Linux. “Search for the
   machine” only listens to advertisements for about 6 s. Without Bluetooth, Next leads to “WiFi in the J.O.E. app first”.
4. **WiFi network.** The name is suggested when the system reveals it. Only 2.4 GHz networks (channels 1–11) work;
   a 5 GHz network gets a warning. Wrong details cut the module off the network until it is reset on the machine, so
   “Send to the machine” needs “I checked the network name and password”. The server checks again: name 1–32 bytes,
   password 8–63 characters or empty.
5. **Joining.** Three live stages: sending → the machine connects → finding it on the home network. Cancel works at any
   time. If the machine never shows up: “Fix the network details” or set it up in J.O.E.
6. **Find and pair.** Pairing starts by itself at the address found. Press OK on the machine.
7. **Who drinks coffee?** Name and emoji of the first household member, or “Later”.
8. **All set!** A summary and “To my coffees”.

Closing (✕ or Esc) stops a join in progress. The WiFi password goes only to the module: it is never written to files,
logs, the job history, API responses or browser storage.

**Simulation modes**

| | `python run.py --simulator` | `python run.py --simulate-setup` |
|---|---|---|
| Machine in the panel | built-in simulator, “paired” by default (switch in Settings) | not paired at start |
| WiFi module | simulated | simulated |
| Pairing in the wizard | **a trial**: a real handshake with the simulated machine, nothing saved | **real**, with the machine simulator on this computer |
| Data | `profiles.simulator.json` | `credentials.simulate.json`, `profiles.simulate.json`, `history.simulate.jsonl` (fresh start every time) |

The **“Simulator: pairing with the machine”** switch (`--simulator` only) makes the panel behave as unpaired: banner,
pairing dialog and wizard. “Search the network” then finds the built-in simulator, so you can pair it again. The state
lives only in memory (paired again after a restart); outside the simulator the request gets `404`, during a brew `409`.
The simulator never pairs with an address outside this computer. `--simulate-setup` has failure variants:
`join-fail` and `no-bluetooth`. Without `--store` and `--data` it never touches the real pairing or profiles.

The Bluetooth scan is read only and runs in a separate process (optional `bleak` from `requirements-ble.txt`).
`tools/ble_recon.py` is a read-only tool for investigating the module (scan, diff of two scans, GATT services).

</details>

### 📱 Phone, app icon and languages

<table>
<tr>
<td><img src="web/icons/icon-192.png" alt="Home-screen icon" width="120"></td>
<td>

- **One layout, built for a phone**, at every screen width. Tabs in a bar pinned to the bottom: My coffees,
  Machine, Statistics and “More” (Maintenance, Settings, All functions). Sheets slide up from the bottom; the editor
  and wizards fill the screen.
- **Home-screen shortcut** with an amber cup icon and a short steaming-cup animation on opening. If you added the
  shortcut earlier, remove it and add it again (the phone caches the old icon).
- **Three languages**: 🇵🇱 Polish, 🇬🇧 English, 🇩🇪 German. On first open the panel follows the browser language
  (anything else falls back to Polish). Drink names of all V2 machines, machine messages and server messages are
  translated; names and notes people type and the library's command descriptions are not.
  Dictionaries: `web/js/locales/`; `python tools/check_locales.py` checks keys and placeholders.
- **Ready for a native app**: a mobile-only SPA with no framework or CDN, with a PWA manifest, talking to the server
  through a JSON API, so it can be wrapped in a WebView. The machine logic (`jura-connect`) stays on the server.

</td>
</tr>
</table>

## ☕ Supported machines

The panel supports **only the JURA WiFi Connect V2 module** (set up over Bluetooth in J.O.E., controlled over WiFi,
TCP 51515). The older WiFi Connect module and the Bluetooth Smart Connect modules are not supported.

- ✅ **Tested** on a JURA **E8 (ED)**, profile EF1120, on the real machine and on the simulator.
- 🔍 **The model is detected** when pairing (tested). The profile sets the drink list, parameter ranges and settings.
- ⚠️ The other models have their own profiles in the library but have not been checked on real hardware.

| Series | Models (version and `jura-connect` profile) |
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

¹ X4 (EB) is only on Espresso Planet's list.

Source: retailers' compatibility lists (Espresso Planet, Crema), because JURA does not publish one in a form that
could be downloaded. The J.O.E. app or the machine's manual is the surest check for your machine. If your model is on
the list but the panel did not detect it, open an issue with the article number from **Machine → Device**.

## 🏗️ Architecture

```
run.py               launcher: detects the system, creates .venv, installs packages, starts the server
run.sh / run.bat     wrappers that start run.py on macOS/Linux and Windows
requirements-ble.txt optional bleak (Bluetooth in the setup wizard)
tools/check_locales.py  dictionary completeness (keys, placeholders, plural forms)
docs/screenshots/    README screenshots (simulator); en/ holds the English ones
web/                 SPA without a framework or CDN (works offline)
  icons/             panel icon (icon.svg) and its PNG versions
  fonts/             Inter and Space Grotesk (OFL), served locally
  js/app.js          views, editor, brewing, statistics, wizards, console
  js/drinks.js       parametric SVG drink illustrations
  js/i18n.js, tr.js  names of alerts, states, settings and processes; tr(), plural forms, dates
  js/locales/        dictionaries pl.js, en.js, de.js
server/
  app.py             HTTP server (stdlib), JSON API, static files, scheduler
  gateway.py         ONE connection to the module, queue, brew jobs
  messages.py        message codes for the panel (code + params)
  profiles.py        profiles + coffees in data/profiles.json (atomic writes)
  history.py         brew history in data/history.jsonl
  schedule.py        coffee for later in data/schedule.json
  meter.py           message log, maintenance forecast, beans left
  backup.py          daily backup of data/ to data/backups/*.zip (last 14)
  provision.py       setup wizard: Bluetooth state, scan, WiFi setup job, simulated module
  ble_probe.py       read-only Bluetooth scan, run in a separate process
```

**Why a “gateway”:** the WiFi Connect module accepts only one connection and drops quick successive connections
(`Connection reset by peer`). The server keeps one connection, queues commands and disconnects after 20 s of
inactivity, so J.O.E. on a phone can connect too. During a brew other commands get `409` (machine busy).

**Server messages** carry a `code` and `params` next to the Polish text
(e.g. `{"error": "…", "code": "busy_job", "params": {"title": "Latte"}}`), and the panel translates known codes.

## 🔒 Security

> [!WARNING]
> **There is no login.** Anyone on the same WiFi network can open the panel and brew coffee. Use it on a trusted
> home network; on a public one start it with `--host 127.0.0.1`.

| Protection | How |
|---|---|
| Local clients only | loopback, private IPv4 (10/8, 172.16/12, 192.168/16) and link-local; VPN/CGNAT (100.64/10) and public addresses get `403` |
| DNS rebinding | the `Host` header must be `localhost`, an IP address or this computer's name (`name.local`) |
| CSRF | every state-changing request needs `X-Jura-App: 1`, which other sites cannot send without a CORS preflight the server never answers |
| Pairing secret | the `auth_hash` never reaches the browser; pairing accepts only private IPv4 addresses and needs `confirm: true` |
| Confirmations | brewing, maintenance, settings and WiFi need a confirmation dialog, and the server accepts them only with `confirm: true`. Exception: “Done, next” in the maintenance guide answers the machine's request in an already approved process; skipping a step needs confirmation |
| Recipe check | the recipe is built and validated locally; an `@tp:00` reply (refused recipe) ends the job and brews nothing |
| WiFi password | goes straight from the request to the module; never saved, logged or returned. The panel runs over HTTP, so a password typed on a phone crosses the home network in clear text |
| Bluetooth | the scan only listens, in a separate process, so a refused permission cannot take the server down |

## ✅ What is verified

| Area | Status |
|---|---|
| Reading status, counters, statistics, settings | ✅ verified on an E8 (ED) |
| Brewing without extra options | ✅ tested on the E8 (ED), in the library also on S8/E6 |
| Lightbrew / Sweet foam, “pause milk → coffee” | ✅ work, tested (the simulator refuses the E8's 17-byte recipe) |
| Interactive maintenance steps | ✅ work, tested |
| Pairing from the panel, model detection | ✅ work, tested |
| Setup wizard, WiFi details over Bluetooth | ✅ work, tested (wizard switched on in Settings) |
| Recent messages, Undo, automatic backups | ✅ checked on the simulator |
| Panel languages (PL, EN, DE) | ✅ available |
| Other machines with WiFi Connect V2 | ⚠️ library profiles, checked on the simulator only (e.g. X4, S8) |
| Coffee for later (brewed by the panel server) | ⚠️ checked on the simulator; the brew itself is the same command as “Brew” |
| Maintenance forecast, beans left | ⚠️ estimates; checked on the simulator and with stub tests. The simulator does not raise product counters, so taking beans off after a brew needs a real machine to confirm |
| PMode, machine timer (`coffee-timer`, console only), machine languages | ⚠️ experimental, simulator only |
| `language-download` | ❌ deliberately unavailable (needs an S-record file) |
| Module firmware update (OTA) | ❌ left out, because it risks bricking the module |

<details>
<summary><b>Test details</b></summary>

The app was tested end to end in headless Chrome against the built-in simulator: profiles, editor, saving, brewing
(success, refused recipe, cancel), destructive commands with confirmation and the 390 px view. Pairing from the panel
was tested on the simulator: start without credentials, pairing, cancelling, restart with saved credentials.
On the real machine only reads were performed at first; later the author also tested brewing (including Lightbrew,
Sweet foam and the milk → coffee pause), pairing from the panel, model detection, the interactive maintenance steps
and the WiFi and Bluetooth setup.

The mobile-only layout and the pairing switch were checked in Chrome on the simulator: every view at 390 px, and at
1280 px My coffees, the editor, the brew confirmation, the pairing dialog, the maintenance guide, the first wizard step
and “All functions”. The pairing switch was checked through the API: switching off, pairing again, brewing and reading
afterwards, `409` during a brew and `404` outside the simulator.

The setup wizard was checked in Chrome in Polish, English and German at 1280, 390 and 360 px: opening by itself,
switching language, “Skip” and closing, opening from the banner and from Settings, a failed and a successful pairing,
creating the first profile, the whole path on the simulated module, a machine that never shows up, cancelling, a too
short password, Bluetooth off, a missing `bleak` and real Bluetooth on a Mac (no answer, most likely for lack of the
system permission). The test password did not show up in the server log, the data files, `/api/jobs`,
`/api/gateway`, `/api/setup/status` or the browser storage.

The December 2026 features (usual coffee, “Coffee ready”, “This week” and CSV, coffee for later) were checked on the
simulator at 390 and 360 px in all three languages, with no horizontal scrolling: the suggestion from seeded history,
the signal only after a finished brew, the CSV with a UTF-8 BOM, the week figures against a manual count, and coffee for
later (refusals for a missing confirmation, a moment under a minute or over 30 days ahead and unknown options; saving,
cancelling, and a plan 70 s ahead brewed by the server and recorded in the history). A busy machine, a plan more than
10 minutes late and a missing pairing were checked with a stub machine. The day and time sheet was checked at 390, 360 and 320 px.

The third-round features (Undo, automatic backups, recent messages, maintenance forecast, beans left) were checked with
unit tests (forecast from synthetic readings and its restart after maintenance, bean deduction and a new baseline,
the message log, creating, pruning and reading backups, restoring with conflict detection), with a stub machine
(read after a brew, reaction to “No beans”), through the API on the simulator, and in Chrome at 390 and 360 px in all
three languages.

Languages: Polish looks the same as before translation; English and German show no Polish text, no raw keys and no
horizontal scrolling; switching works without a reload; drink names were checked on the S8 (EF1091) and X4 (EF1105).

The launcher was checked on macOS (start without `.venv`, reinstall after a `requirements.txt` change, a broken `.venv`,
start from Python 3.9) and with a `cp1252` console as on Windows.

**Not checked:**

- adding the shortcut to the iPhone home screen, and Safari on iOS in general (including the date and time fields
  and the sound);
- coffee for later on a real machine;
- on a real E8: taking beans off from the counters and how accurate both estimates are;
- the launcher on Linux and Windows (`run.bat`, `.venv\Scripts`, `py -3.x`): written from the documentation, not run yet.

</details>
