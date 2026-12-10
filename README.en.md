# Jura: local coffee machine panel

A local web app that controls JURA coffee machines with the **WiFi Connect V2** module (TCP 51515).
Built on the [`jura-connect`](https://pypi.org/project/jura-connect/) library (protocol reverse-engineered
from the J.O.E. app). Tested on a **JURA E8 (ED)**; it supports every machine with this module
([list of compatible machines](#supported-machines)). The model is detected automatically when pairing.

Polska wersja: [README.md](README.md).

- **Household profiles** with their own coffees: strength, water amount, temperature, foam, options.
- **Coffee editor** with a live preview. The SVG illustration changes together with the parameters.
- **Brewing with progress** (`@TV:` frames) and a “Stop” button (`@TG:FF`).
- **Quick brew**: “Again” repeats the last coffee with one tap, and a link opens one specific coffee (iPhone shortcut, NFC sticker).
- **Usual at this time**: when someone drank the same coffee at least 3 times in the last 30 days within ±90 minutes of the current time, My coffees offers it instead of the last one.
- **Coffee ready**: a short chime, vibration (Android only) and “☕ Ready” in the tab title when a brew finishes. Switched on per device in Settings.
- **Maintenance forecast** (estimate): “Cleaning in about 2 days”, “Descaling in about 26 days” under the wear gauges, from how fast wear rose over the last 14 days. It appears after at least 2 days of readings. With less than 3 days left a chip shows on My coffees. Data in `data/wear.jsonl`.
- **Beans left** (estimate): after “I refilled the beans” (250 / 500 / 1000 g or another weight) the panel takes grams off for every coffee, including ones started on the machine itself, from the product counters. It shows “Beans for about 3 days”, and when the machine reports “No beans” the estimate drops to zero. Grams per drink are an approximation (the machine does not report them), so there is a “grind less / more” correction from −20% to +30%. Data in `data/beans.json`.
- **Recent messages**: the Machine tab shows when e.g. “No beans” or “Empty the tray” appeared and cleared. Statistics count water refills, grounds and tray emptied over the last 7 days. Messages are logged whenever the panel reads the machine status (`data/alerts.jsonl`).
- **Undo delete**: a deleted coffee or profile can be brought back for 6 s with “Undo” in the notification, in the same place on the list and with its counters.
- **Coffee for later**: pick a day and time (up to 30 days ahead) and the panel server brews the saved coffee by itself at that moment with the ordinary brew command, Lightbrew and Sweet foam included. Every device sees the plans on My coffees and can cancel them there. The computer running the panel must be on at that time; a plan more than 10 minutes late (server off, machine busy) is skipped and recorded in the history as failed. Plans live in `data/schedule.json`.
- **Order for guests**: collect coffees from the menu and from household members (with a −/＋ count and the guest's name), start once, and the panel brews them one after another, asking before each next one whether a cup is in place.
- **Machine warnings everywhere**: a message count on the “Machine” tab and a warning in the brew dialog (e.g. “No beans”).
- **Household statistics**: who drinks how much, favourite coffees, brewing hours, recent brews, a “This week” summary (against the previous 7 days) and a CSV export of the history.
- **Machine status**: messages, maintenance wear, counters, drink statistics.
- **Maintenance with a step-by-step guide**: cleaning, descaling, filter, milk system rinse and cleaning.
- **Tidy coffees**: duplicate, copy to another profile, reorder.
- **Machine configuration**: water hardness, auto off, display language, units, brewing mode and the WiFi module, and a new machine can be set up over WiFi and Bluetooth. Plus a profile backup and an **automatic daily backup**: once a day the server saves profiles, history, plans, beans and messages to `data/backups/YYYY-MM-DD.zip`, keeps the last 14, and each one can be downloaded or restored in Settings (the server makes today's backup before restoring).
- **All API functions**: a console with the library's 53 commands, generated from its registry.
- **Three panel languages**: Polish, English and German, chosen separately on each device.
- **A mobile app**: the panel is built for a phone and looks the same on a computer (one narrow column). The home-screen shortcut has an icon in the panel's style.
- **[Machine setup wizard](#machine-setup-wizard)**: language, WiFi network over Bluetooth, pairing and a first profile, step by step. It works and has been tested.
- **Ready to be converted into a native iOS and Android app**: the mobile interface (an SPA with no framework or CDN, with a PWA manifest) talks to the server through a separate JSON API, so it can be wrapped in a native app.

## Supported machines

The panel supports **only the JURA WiFi Connect V2 module** (set up over Bluetooth in the J.O.E. app,
controlled over WiFi, TCP port 51515). The older WiFi Connect module and the Bluetooth modules (Smart Connect) are not supported.

- **Tested** on a JURA **E8 (ED)**, profile EF1120, on the real machine and on the simulator
  (details in [What is verified](#what-is-verified-and-what-is-experimental)).
- **The model is detected automatically** when pairing: the panel asks the module for its article number and picks
  the machine profile from the J.O.E. catalogue that ships with `jura-connect`. The profile defines the drinks,
  parameter ranges and settings. Detection works and has been tested.
  When the model cannot be detected, the panel keeps the E8 profile (EF1120) or the one given with `--machine-type`.
- The other models on the list have their own profiles in the library but have not been checked on real hardware.

Machines compatible with WiFi Connect V2 (model version and `jura-connect` profile in brackets):

| Series | Models |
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

¹ X4 (EB) appears on the Espresso Planet list only.

Source of the list: retailers' compatibility lists (Espresso Planet, Crema), because JURA does not publish one
in a form that could be retrieved. The J.O.E. app or the machine's manual is the most reliable check for a specific machine.
If your model is on the list but the panel did not recognise it, open an issue with the article number
from **Machine → Device**.

## What it looks like

The screenshots come from the built-in simulator (`--simulator`) with the demo profiles **Radek**, **Gosia** and **Zuzia**
(Polish coffee names) and a sample brew history (the history is not tracked by git).
The profiles are shipped in [`data/profiles.simulator.json`](data/profiles.simulator.json), so the simulator starts
with them straight away. The real machine's profiles are kept separately in `data/profiles.json`.
With a real machine the panel looks the same; only the messages and counters differ.

The panel is a mobile app: every screenshot is a phone screen (390 px), and on a computer the panel shows the same
layout as one phone-width column in the middle of the window. The “SIMULATOR” label in the header and the pairing
switch in Settings exist only in simulation mode.

### Household profiles

<img src="docs/screenshots/en/01-profile.jpg" alt="Profile picker" width="260">

The panel starts with “Who's having coffee?”. Every household member has a profile with an emoji, a colour
and a brew count. The browser remembers the chosen profile, so on a phone you pick it once.

<img src="docs/screenshots/en/02-my-coffees.jpg" alt="My coffees" width="260">

“My coffees” are one person's saved drinks. A card shows the drink's illustration, its name, the brew count
and a short summary of the parameters (strength, water amount, temperature). The full parameters and the note
are in the editor. One “Brew” button makes the coffee. Above the coffees is the last one brewed, with an “Again” button.
At the top, the “My coffees | Machine menu” switch moves between your own coffees and the machine's menu.
Tapping the name in the header opens “Edit profile” and “Switch profile”.

The “⋯” button on a card opens the coffee's options: edit, duplicate, copy to another profile, move up
or down, shortcut link and delete. On a computer you can also reorder by dragging cards.

A **shortcut link** (`#/brew/<profile>/<coffee>`) opens the panel straight at that coffee's brew confirmation.
On an iPhone you can turn it into a shortcut in the Shortcuts app (“Open URLs”); on Android or iPhone you can
write it to an NFC sticker next to the machine. The confirmation stays, so the link alone never brews anything.

### Coffee editor

<img src="docs/screenshots/en/03-editor.jpg" alt="Coffee editor" width="260">

At the top of the editor you pick a drink from the machine's menu; below, you set its parameters.
Slider ranges come from the machine profile (E8, EF1120 in the screenshots). Strength is ten bars you tap.
The preview under the drink strip changes live with the parameters; for milk drinks the milk and foam layers grow too.
On a phone the editor fills the screen, and “Brew without saving” and “Save changes” stay pinned to the bottom.
The Lightbrew and Sweet foam options and the milk → coffee pause work and have been tested. The “Experimental” markers on them in the editor come from the machine profile's data.

### Brewing

<img src="docs/screenshots/en/04-confirm.jpg" alt="Brew confirmation" width="260">

Every brew needs confirmation. A panel that slides up from the bottom shows a summary of the recipe and the address
of the machine that gets the order. “Brew now” stays disabled until you tick “I understand and confirm”.
If the machine reports a problem (e.g. “No beans”, “Fill the water tank”), the panel also shows a warning with the last status read.

<img src="docs/screenshots/en/05-brewing.jpg" alt="Brewing with progress" width="260">

While brewing, the panel shows the progress from the machine's `@TV:` frames: percentage and current step,
e.g. “Pouring water”. The illustration fills up with the progress. “Stop” sends `@TG:FF` and stops the brew.

### Machine menu

<img src="docs/screenshots/en/06-menu.jpg" alt="Machine menu" width="260">

The menu lists every drink in your machine's profile (12 drinks of the E8, EF1120 in the screenshots).
Each can be brewed with the default settings or adjusted (“Adjust”) and saved to your profile.
The menu opens with the “Machine menu” switch at the top of the “My coffees” tab.

### Machine status

<img src="docs/screenshots/en/07-machine.jpg" alt="Machine status" width="260">

This view shows the machine's messages (e.g. “No beans”, “Cleaning needed”) and wear before maintenance:
cleaning, filter and descaling. Below are the counters and drink statistics. “Quick actions” lock the machine's
panel, stop the current step, restart the WiFi module or put the machine on standby.

The panel refreshes the machine status in the background (at most every 2 minutes or so) when the connection
to the machine is open anyway, e.g. after a brew or a read. It never opens a connection just for that,
so the J.O.E. app keeps access to the module. The number of messages that need attention appears on the
“Machine” tab (red for missing water, beans and the like; yellow for maintenance).

### Statistics

<img src="docs/screenshots/en/14-statistics.jpg" alt="Statistics" width="260">

Statistics show coffees brewed from the panel: today, this week, this month and in total, who drinks how much,
favourite coffees (with the emoji of the people who drink them), brewing hours and recent brews with their result
(done, stopped, error). The range is 7 days, 30 days or the whole history.
The history is saved in `data/history.jsonl` (simulator: `data/history.simulator.jsonl`) and is not tracked by git.
The screenshot shows sample history generated for the simulator.

### Maintenance

<img src="docs/screenshots/en/08-maintenance.jpg" alt="Maintenance" width="260">

From here you start cleaning, descaling, filter change, and milk system rinse and cleaning remotely.
The processes are a list, and the one the machine asks for is at the top and highlighted.
Every process needs confirmation, because you have to go to the machine (tablet, descaler, water).

<img src="docs/screenshots/en/17-mobile-maintenance-wizard.jpg" alt="Maintenance guide" width="300">

Once a process starts, the panel opens a full-screen guide. It shows the current step in large type (“Empty the tray”,
“Insert the tablet”), the steps already done as a checklist and a “Done, next” button when the machine waits for confirmation.
There are also “Next step”, “Stop” and a “Skip the quality assistant step” link.
Closing the window does not stop the process; “Follow running process” returns to it later.
The process steps were reverse-engineered from the J.O.E. app. The interactive steps work and have been tested.

### Settings

<img src="docs/screenshots/en/09-settings.jpg" alt="Settings" width="260">

At the top is the **panel language** (Polish, English, German). The machine settings below are water hardness
(a slider with a “Save” button) and auto off, the machine's display language, units, brewing mode and quality assistant
as rows: tapping a row opens a panel with the options, and “Save” still asks for confirmation.
Next comes the WiFi module. Every change saved to the machine needs confirmation. Re-pairing, e.g. after an IP change, is here too.

At the bottom is the **profile backup**: “Download backup” saves profiles and coffees to a JSON file,
and “Load backup” adds the profiles from a file to the current ones or replaces all of them (after confirmation).
The backup also works without a paired machine.

In simulation mode there are two more switches here: the [machine setup wizard](#machine-setup-wizard)
and “Simulator: pairing with the machine” (see [Simulation modes](#simulation-modes)).

### All API functions

<img src="docs/screenshots/en/10-advanced.jpg" alt="All functions" width="260">

The console holds all 53 commands of the `jura-connect` library, with search and descriptions.
The “Read”, “Change state” and “Unavailable” buttons pick a group of commands, and the search looks through every group.
Read-only commands run straight away. Commands in the “Change state” group need confirmation.
A command's result appears in the console docked above the bottom bar (tap it to expand).
Command descriptions come from the library and stay in English in every panel language.

### Pairing from the panel

<img src="docs/screenshots/en/11-pairing.jpg" alt="Pairing" width="260">

Without a pairing the panel walks you through it. The pairing dialog slides up from the bottom.
“Search the network” finds the machine by itself; then click “Pair” and press OK on the machine.
You can also type the IP address by hand.

### Machine setup wizard

The wizard takes you from a machine “straight out of the box” to the first coffee from the panel: language,
the machine's WiFi network (over Bluetooth), pairing with this computer and a first household profile. Every step
fills the screen, with a progress bar (“Step 2 of 5: Machine”) and a round Back button beside the main button.

> **Status: it works and has been tested.** The wizard sets up the machine over WiFi and Bluetooth: the WiFi Connect V2
> module takes the network details over Bluetooth, and the panel sends them and carries on to pairing. For trying it
> without a machine it also works with a simulated module: in the built-in simulator (`--simulator`) and in
> `--simulate-setup` mode. A machine that is already on WiFi can also be paired with just the
> [“Pair machine” dialog](#pairing-from-the-panel).

#### Switching it on

<img src="docs/screenshots/en/19-wizard-settings.jpg" alt="Setup wizard in Settings" width="260">

**Settings → Setup wizard → the “Off/On” switch.** The switch is off by default.
The setting applies to that device (browser), so each household member switches it on for themselves.
Once on, a “Setup wizard” button appears next to it, and when the machine is not paired (`--simulate-setup`, or
“Pairing” switched off in the simulator) the wizard opens by itself when you open the panel and is also on the
“Machine not paired” banner.

#### Step by step

<img src="docs/screenshots/en/20-wizard-welcome.jpg" alt="Wizard: welcome" width="240"> <img src="docs/screenshots/en/21-wizard-machine.jpg" alt="Wizard: choose a path" width="240"> <img src="docs/screenshots/en/22-wizard-bluetooth.jpg" alt="Wizard: Bluetooth" width="240">

1. **Welcome.** Pick the panel language (Polish, English, German); the wizard switches at once.
   “Skip, set up later” closes the wizard until the panel is opened again (nothing is changed).
2. **Your machine.** Two paths:
   - **“It is already on WiFi”**: the machine was connected before, e.g. in the J.O.E. app. The wizard goes straight
     to pairing (step 6).
   - **“New, or not on WiFi yet”**: the module does not know the home network, so it has to get it over Bluetooth.

   In simulation a yellow “Simulation” box sits above the choice; on a server that is already paired a red warning
   says a new pairing replaces the current one.
3. **Bluetooth on the panel's computer.** The machine is searched for by the computer running the panel server
   (its name is in the text), not by the phone you tap on, so the machine must be within a few metres of that computer.
   - A status box: “Bluetooth works” or the exact problem (no `bleak` package, Bluetooth off, no system permission,
     no adapter, no answer) with a hint for macOS, Windows or Linux and a “Check again” button.
   - How to put the machine into app connection mode (on the E8: button 0, the J.O.E. connection item, confirm).
   - “Search for the machine” listens to Bluetooth advertisements for about 6 s and sends nothing. A device that looks
     like the machine is at the top, selected and labelled “This may be your machine”, with its signal strength.
     The rest are folded under “Other devices nearby”.
   - When Bluetooth does not work, Next leads to **“WiFi in the J.O.E. app first”**: three points on setting the
     network in the official app, then back to pairing.

<img src="docs/screenshots/en/23-wizard-wifi.jpg" alt="Wizard: WiFi network" width="240"> <img src="docs/screenshots/en/24-wizard-joining.jpg" alt="Wizard: joining" width="240"> <img src="docs/screenshots/en/25-wizard-pairing.jpg" alt="Wizard: pairing" width="240">

4. **WiFi network for the machine.**
   - The network name is suggested from the panel computer's network when the system reveals it (macOS usually hides it).
   - The password has an eye button to show it. An empty password is allowed only for an open network.
   - The panel reminds you that the module supports only 2.4 GHz networks (channels 1–11), and shows a separate
     warning when the computer is on a 5 GHz network.
   - A red “Warning” box: wrong details cut the module off the network and only a reset of the module on the
     machine helps.
   - “Send to the machine” works only after ticking “I checked the network name and password”.
   - The server checks the details again: name 1–32 bytes, password 8–63 characters or empty.
5. **The machine joins the network.** Three live stages: sending the details → the machine connects to WiFi →
   finding the machine on the home network. Cancel stops it at any time. When the machine never shows up on the
   network the wizard says so plainly and offers two ways on: “Fix the network details” (the name stays, the password
   has to be typed again) or setting it up in the J.O.E. app.
6. **Find and pair the machine.** After a successful join, pairing starts by itself at the address found in the
   previous step. On a real machine you press OK on it; the simulator confirms by itself. On the
   “It is already on WiFi” path this is the same view as the pairing dialog: “Search the network” or an IP address
   and “Pair”. Back after a successful pairing returns to the WiFi form, not to the finished steps.

<img src="docs/screenshots/en/26-wizard-profile.jpg" alt="Wizard: first profile" width="240"> <img src="docs/screenshots/en/27-wizard-done.jpg" alt="Wizard: done" width="240">

7. **Who drinks coffee?** Name and emoji of the first household member, “Create profile” or “Later”. If there are
   profiles already, the wizard just shows them.
8. **All set!** A summary and a “To my coffees” button. In the simulator the wizard reminds you that the panel keeps
   using the built-in simulator.

Closing the dialog (✕ or Esc) at any step stops a join in progress and hides a wizard that opened by itself until
the panel is opened again.

#### Simulation modes

| | `python run.py --simulator` | `python run.py --simulate-setup` |
|---|---|---|
| Machine in the panel | built-in simulator, “paired” by default (switch in Settings) | not paired at start |
| WiFi module | simulated | simulated |
| Pairing in the wizard | **a trial**: a real handshake with the simulated machine, nothing saved | **real**, with the machine simulator on this computer |
| Data | `profiles.simulator.json` | `credentials.simulate.json`, `profiles.simulate.json`, `history.simulate.jsonl` (fresh start every time) |

**The pairing switch (`--simulator` only).** Settings has a “Simulator: pairing with the machine” switch.
When it is off, the panel behaves as it does before pairing: the banner, the pairing dialog and the setup wizard,
and brewing and reads ask for pairing. “Search the network” then finds the built-in simulator itself, so you can pair
it again (a trial pairing, nothing is saved) and the panel returns to “paired”. The switch state lives only in
the server's memory, so after a restart it is “paired” again. Outside the simulator the server refuses the request
(`404`), and during a brew it answers `409`.

The simulator never pairs with an address that is not on this computer, so a real machine on the network gets no
pairing request. `--simulate-setup` has failure variants for testing: `join-fail` (the machine never shows up on the
network) and `no-bluetooth` (Bluetooth off). Without `--store` and `--data` it never touches the real pairing or
profiles.

#### WiFi password

The password goes only to the module. The panel never writes it to files, logs, the job history,
API responses or browser storage, and the password field is empty when you come back to the form.

#### What's next

Sending the WiFi details over Bluetooth works and has been tested. The Bluetooth scan is read only and runs in
a separate process (the optional `bleak` package from `requirements-ble.txt`, which the launcher installs).
`tools/ble_recon.py` stays as a tool for investigating the module (scan, diff of two scans, GATT service list; read only).

### Phone

<img src="docs/screenshots/en/16-mobile-coffee-options.jpg" alt="Coffee options on a phone" width="240"> <img src="web/icons/icon-192.png" alt="Home-screen shortcut icon" width="120">

The panel has one layout, built for a phone, at every screen width. The tabs sit in a bar pinned to the bottom:
My coffees, Machine, Statistics and “More” (Maintenance, Settings, All functions). The machine menu is a switch
at the top of the “My coffees” tab. The profile picker fits on one screen, and the coffees are cards, two per row.
The coffee options (“⋯”), the brew confirmation and pairing slide up from the bottom, and the editor and the wizards fill the screen.
On a computer the same layout stands in one phone-width column.

That way you can brew from the sofa.
Open the address from [Running](#running) in the phone's browser on the same WiFi network.
You can add the panel to the home screen: in Safari or Chrome on iPhone “Share” → “Add to Home Screen”,
in Chrome on Android “Add to Home screen”. The shortcut has a cup icon on an amber background, in the panel's style (`web/icons/apple-touch-icon.png`, 180 × 180 px),
and on opening the panel shows a short steaming-cup animation. If the shortcut was added earlier, remove it and add it again,
because the phone caches the old icon.

The interface is prepared for conversion into a native iOS and Android app (wrapped in a WebView): it is a mobile-only SPA
with no framework or CDN and with a PWA manifest, and it talks to the server through a separate JSON API. The logic that
talks to the machine (`jura-connect`) stays on the server side.

### Languages

<img src="docs/screenshots/en/18-mobile-language.jpg" alt="Panel language switch" width="240">

The panel speaks **Polish**, **English** and **German**. On first open it follows the browser language
(any other language falls back to Polish). Change it in **Settings → Panel language**; the page does not reload.
The choice is saved on that device, so everyone in the household can use a different language on their own phone.
Drink names of all V2 machines, machine messages and states, and server messages are translated too.
Things people type (names, coffee titles, notes) and the library's command descriptions in “All functions”
(English) are not translated. The machine's display language is a separate machine setting.

The dictionaries live in `web/js/locales/` (`pl.js`, `en.js`, `de.js`). `python tools/check_locales.py` checks
that every dictionary has the same keys and the same placeholders (`{name}`) as the Polish one.

## Running

Python ≥ 3.11 is enough. The launcher does the rest on **macOS, Linux and Windows**.
The server can run on any computer on the home network: a PC, a Mac or a Raspberry Pi (Linux).

**macOS / Linux**

```bash
./run.sh                       # real machine (credentials “JuraE8” from jura-connect)
./run.sh --simulator           # simulator: nothing reaches the machine, ideal for playing around
./run.sh pair 192.168.68.113   # pair again (press OK on the machine)
```

**Windows** (CMD, PowerShell or double-click `run.bat`)

```bat
run.bat
run.bat --simulator
run.bat pair 192.168.68.113
```

On any system you can also start the launcher directly: `python run.py --simulator`.

#### What the launcher (`run.py`) does

1. Detects the system (macOS, Linux, Windows) and architecture and prints them at start-up.
2. Looks for Python ≥ 3.11: first the one it was started with, then `py -3.14` … `py -3.11` on Windows,
   `python3.14` … `python3.11` on Linux, and on macOS also in Homebrew (`/opt/homebrew`, `/usr/local`) and the python.org installer.
3. Creates `.venv` with the layout for the system (`.venv/bin` or `.venv\Scripts`).
   If `.venv` is broken or copied from another system, it recreates it.
4. Installs the packages from `requirements.txt`, and again whenever that file changes (it remembers the file's hash).
   Then, separately, the optional Bluetooth support from `requirements-ble.txt` (`bleak`). A failure there only prints
   a note: the panel starts without Bluetooth, and the launcher tries again after 24 h or when the file changes.
5. Starts the server with UTF-8 on the console, so Polish characters and ☕ do not crash it on Windows.

The launcher does not install Python or system packages itself. When something is missing, it prints the command for your system:

| System | No Python 3.11+ | Notes |
|---|---|---|
| macOS | `brew install python@3.13` | The system `python3` (3.9) is enough to start the launcher, which finds a newer Python itself. |
| Linux (Debian/Ubuntu) | `sudo apt install python3 python3-venv` | Without `python3.X-venv`, `.venv` cannot be created. The launcher detects this and prints the exact package name. |
| Linux (Fedora/Arch/openSUSE) | `dnf` / `pacman` / `zypper` | The package manager is detected from `/etc/os-release`. |
| Windows | `winget install -e --id Python.Python.3.13` | Or the python.org installer with the “py launcher” option. `run.bat` skips the Microsoft Store `python` stub. |

The server listens on all of the computer's interfaces. At start-up it prints the port and the addresses where the panel is available
(the console output is in Polish):

```
☕  Jura panel (ekspres 192.168.68.113)
   Port: 8765
   Na tym komputerze: http://localhost:8765
   Z innych urządzeń w tej samej sieci:
     http://192.168.68.112:8765   (en0)
```

The addresses are detected at every start, so the panel works on any network without code changes.
Options:

- `./run.sh --port 9000` changes the port.
- `./run.sh --host 127.0.0.1` limits access to this computer.
- `./run.sh --host 192.168.68.112` listens on one interface only.

On Windows pass the same options to `run.bat`, e.g. `run.bat --simulator --port 9000`.

On first start the system may ask about incoming connections. Allow them so the panel opens from a phone:

- **macOS**: the dialog “Do you want the application Python to accept incoming network connections?”. Click “Allow”.
- **Windows**: Windows Defender Firewall asks about access for Python. Tick **private networks** and click “Allow”.
  The home network must use the “Private” profile in Windows, not “Public”.
- **Linux**: if `ufw` or `firewalld` runs, open the port, e.g. `sudo ufw allow 8765/tcp`.

### First start on another computer

If this computer has no pairing yet (no `JuraE8` entry in jura-connect's `credentials.json`),
the server starts in **unpaired** mode and the panel shows a **“Pair machine”** button:

1. Click “Pair machine” (the banner or any view that needs the machine).
2. “Search the network” finds the machine with the same UDP broadcast the J.O.E. app uses. You can also type the IP address.
3. Click “Pair” and press **OK** on the machine's display within 120 s.

The credentials are saved in the same `credentials.json` as `jura-connect pair` uses (with 0600 permissions),
and the panel switches to the machine without a restart. Every computer gets its own `conn_id`.
Profiles and coffees can be set up before pairing, but brewing, status and settings need it.
Re-pairing, e.g. after an IP change or a `WRONG_HASH` error, is in **Settings → Pairing**.

Options: `--port 8765`, `--machine JuraE8`, `--store <credentials.json>`, `--data <directory>`.

## Architecture

```
run.py               launcher: detects the system, creates .venv, installs packages, starts the server
requirements-ble.txt optional bleak (Bluetooth in the setup wizard)
run.sh / run.bat     wrappers that start run.py on macOS/Linux and Windows
tools/check_locales.py  dictionary completeness (keys, placeholders, plural forms)
docs/screenshots/    README screenshots (simulator); en/ holds the English ones
web/                 SPA without a framework or CDN (works offline)
  icons/             panel icon (icon.svg) and its PNG versions for iPhone, Android and browsers
  fonts/             Inter and Space Grotesk fonts (OFL, licence texts alongside), served locally
  js/app.js          views, editor, brewing, statistics, setup wizard and maintenance guide, console
  js/drinks.js       parametric SVG drink illustrations (names of every V2 machine's drinks)
  js/i18n.js         names of alerts, states, settings and processes (from the dictionaries)
  js/tr.js           translations: tr(), plural forms, dates, language choice
  js/locales/        dictionaries pl.js, en.js, de.js
server/
  app.py             HTTP server (stdlib), JSON API, static files
  messages.py        message codes for the panel (code + params) and their Polish texts
  provision.py       setup wizard: Bluetooth state, scan, WiFi setup job, simulated module
  ble_probe.py       read-only Bluetooth scan, run in a separate process
  gateway.py         ONE connection to the module, queue, brew jobs
  profiles.py        profiles + coffees in data/profiles.json (atomic writes), order, backup
  history.py         brew history in data/history.jsonl (one JSON line per brew)
  meter.py           machine message log, maintenance forecast and bean estimate (data/alerts.jsonl, wear.jsonl, beans.json)
  backup.py          daily backup of data/ to data/backups/*.zip (last 14)
```

**Why a “gateway”:** the WiFi Connect module accepts only one connection and drops quick successive
connections (`Connection reset by peer`). So the server keeps one connection, queues commands and disconnects
after 20 s of inactivity, so the J.O.E. app on a phone can connect too. During a brew other commands get `409` (machine busy).

**Server messages:** errors and job messages carry a `code` and `params` next to the Polish text
(e.g. `{"error": "…", "code": "busy_job", "params": {"title": "Latte"}}`). The panel translates known codes
and shows the text as it is for anything else, such as English errors from the library.

## Security

- By default the server listens on all interfaces (`--host 127.0.0.1` limits it to this computer).
  **There is no login:** anyone on the same WiFi network can open the panel and brew coffee.
  Use it on a trusted home network, and start it with `--host 127.0.0.1` on a public one.
- Only clients from local addresses are served: loopback, private IPv4 (10/8, 172.16/12, 192.168/16) and link-local.
  VPN and CGNAT addresses (100.64/10) and public ones get `403`.
- The `Host` header must be `localhost`, an IP address or this computer's name (`name.local`).
  This protects against DNS rebinding.
- Every request that changes state needs the `X-Jura-App: 1` header.
  Other sites cannot send it without a CORS preflight, which the server does not answer. This protects against CSRF.
- The pairing `auth_hash` never reaches the browser.
- The WiFi password from the wizard goes from the request straight to the module.
  The server does not save it, log it, keep it in a job or return it from the API. The panel runs over HTTP, so a password
  typed on a phone crosses the home network in clear text; sending needs `confirm: true`.
- The Bluetooth scan only listens to advertisements. It runs in a separate process, so a permission refusal by the
  system cannot take the server down.
- Pairing from the panel accepts only private IPv4 addresses and needs `confirm: true`.
- Commands that change something (brewing, maintenance, saving settings, WiFi) need confirmation in a dialog
  with the library's warning. The server accepts them only with `confirm: true`.
  Exception: in the maintenance guide, “Done, next” confirms a step without a separate dialog, because it answers
  the machine's request in a process that was already approved. Skipping a step (“Next step”, “Skip the quality
  assistant step”) needs confirmation.
- The recipe is built and validated locally before anything reaches the machine.
  An `@tp:00` reply (the machine refused the recipe) ends the job with an error and brews nothing.

## What is verified and what is experimental

| Area | Status |
|---|---|
| Reading status, counters, statistics, settings | ✅ verified on an E8 (ED) |
| Other machines with WiFi Connect V2 | ⚠️ library profiles, checked on the simulator only (e.g. X4, S8) |
| Brewing without extra options | ✅ tested on the E8 (ED), in the library also on S8/E6 |
| Lightbrew / Sweet foam options | ✅ work, tested (the simulator refuses the E8's 17-byte recipe) |
| “Pause milk → coffee” parameter | ✅ works, tested |
| Interactive process steps (maintenance guide) | ✅ work, tested |
| PMode, timer, machine languages | ⚠️ experimental, tested on the simulator only |
| Maintenance forecast, beans left | ⚠️ estimates; checked on the simulator and with stub tests. The simulator does not raise product counters, so taking beans off after a brew needs a real machine to confirm |
| Recent messages, Undo, automatic backups | ✅ checked on the simulator |
| Coffee for later (brewed by the panel server) | ⚠️ checked on the simulator; the brew itself is the same command as “Brew” |
| Machine timer (`coffee-timer`) | ⚠️ experimental, only in “All functions”, checked on the simulator only |
| Pairing from the panel (“Pair machine” button) | ✅ works, tested |
| Setup wizard (WiFi and Bluetooth) | ✅ works, tested (switched on in Settings) |
| Sending WiFi details over Bluetooth | ✅ works, tested |
| Model detection when pairing | ✅ works, tested |
| Panel language dictionaries (PL, EN, DE) | ✅ available |
| `language-download` | ❌ deliberately unavailable in the panel (needs an S-record file) |
| Module firmware update (OTA) | ❌ left out, because it risks bricking the module |

## Tests

The app was tested end to end in headless Chrome against the built-in simulator:
profiles, editor, saving, brewing (success, refused recipe, cancel), destructive commands
with confirmation and the 390 px mobile view.
Pairing from the panel was tested on the simulator: start without credentials, pairing, cancelling,
restart with saved credentials. The layout was checked for overflow at 1440, 1180, 1000, 820, 390 and 360 px.
On the real machine only reads were performed at that time. Later the author also tested on it: brewing (including the Lightbrew and Sweet foam options and the milk → coffee pause), pairing from the panel, model detection, the interactive maintenance steps and the WiFi and Bluetooth setup.

The bottom bar, statistics, maintenance guide, coffee link, duplicating, ordering and backup import were checked
on the simulator in Chrome at 1280, 1024, 820, 390, 375 and 360 px, also in unpaired mode.

The setup wizard (in simulation mode) was checked in Chrome against an unpaired server, in Polish, English and German,
at 1280, 390 and 360 px: opening by itself, switching language inside the wizard, “Skip” and closing (it comes back
only in a new session), opening from the banner and from Settings, a failed pairing with “Try again”,
a successful pairing (server reply simulated in the test) and creating the first profile.

In an earlier version, against a real-mode server (with and without `bleak`) the wizard was absent from every view, and its API
answered `setup_disabled`. In the built-in simulator the Settings switch and the whole path with a trial pairing were checked.
The Bluetooth and WiFi steps were checked in Chrome in Polish, English and German (1280, 390 and 360 px):
the whole path on the simulated module up to a real pairing with the machine simulator, a machine that never shows up
on the network, cancelling while joining, a too short password, Bluetooth off, a missing `bleak` package and real
Bluetooth on this Mac (Bluetooth did not answer, most likely for lack of the system permission: message and hint). The test password did not show up in the
server log, the data files, `/api/jobs`, `/api/gateway`, `/api/setup/status` or the browser storage.

The entries in this section about layout, screen widths and screenshots (including the language checks below)
describe the previous layout, with a sidebar. The new, mobile-only layout and the pairing switch were checked in
Chrome on the built-in simulator: every view at 390 px, and at 1280 px My coffees, the editor, the brew confirmation,
the pairing dialog, the maintenance guide, the first step of the setup wizard and “All functions”.
Checked: the editor (strength bars), the brew
confirmation (button disabled until the box is ticked), brewing with progress, the maintenance guide, settings with the
options panel and the save confirmation, “All functions” with filters and the console, the pairing dialog and the setup
wizard from start to finish (including pairing). The pairing switch was checked through the API: switching off,
pairing again through “Search the network”, brewing and reading afterwards, `409` during a brew and `404` outside
the simulator (`--simulate-setup`).
**Not checked**: adding the shortcut to the iPhone home screen (Chrome or Safari), and Safari on iOS in general.

The December 2026 features (usual coffee at this time, the “Coffee ready” signal, “This week” and CSV, coffee for later) were checked on the simulator in Chrome at 390 and 360 px in Polish, English and German, with no horizontal scrolling. Checked: the suggestion from seeded history, the signal only after a finished brew (not after a cancelled one, nothing with sound off), the CSV file with a UTF-8 BOM, the week figures against a manual count, and coffee for later: `POST /api/schedule` refuses a missing confirmation, a moment less than a minute or more than 30 days ahead and unknown options; the plan is saved to disk, shows in `/api/gateway`, cancelling works, and a plan 70 s ahead was brewed by the server by itself and recorded in the history. A busy machine (retry), a plan more than 10 minutes late and a missing pairing were checked with a stub machine. The day and time sheet was checked at 390, 360 and 320 px. **Not checked**: coffee for later on a real machine, Safari on an iPhone (the date and time fields), and the sound on an iPhone.

The third-round features (Undo, automatic backups, recent messages, maintenance forecast, beans left) were checked with unit tests: the forecast from synthetic readings and its restart after maintenance, bean deduction and a new baseline when counters go back, the message change log, creating, pruning to 14 and reading backups, and restoring a coffee and a profile with conflict detection. The read after a brew and the reaction to “No beans” were checked with a stub machine. On the simulator through the API: refusals (bad weight, unconfirmed restore, missing header, unknown backup), downloading and restoring a backup. In Chrome at 390 and 360 px in Polish, English and German, with no horizontal scrolling: the chips on My coffees, forecast and beans on Machine, refilling and correcting beans, deleting a coffee and a profile with Undo, backups in Settings. **Not checked** on a real E8: taking beans off from the counters and how accurate both estimates are.

The languages were checked on the simulator in Chrome:

- Polish looks the same as before translation (text of every view and dialog compared at 1280 and 360 px).
- English and German at 1280, 390 and 360 px: no Polish text, no raw keys and no horizontal scrolling.
- Switching the language works without a reload and survives a refresh.
- Brewing and server errors show messages in the chosen language.
- Drink names were checked on the S8 (EF1091) and X4 (EF1105) profiles.

The launcher (`run.py`) was checked on macOS: start without `.venv`, reinstall after a `requirements.txt` change,
rebuilding a broken `.venv` and starting from an older Python 3.9 (the launcher found 3.14 itself).
The server was started with a `cp1252` console, as on Windows. It used to crash on the ☕ character and now starts correctly.
The Linux and Windows paths (`run.bat`, `.venv\Scripts`, `py -3.x`, addresses via `getaddrinfo`) follow the documentation
but **have not been run on those systems yet**.
