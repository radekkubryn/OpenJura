#!/usr/bin/env python3
"""Cross-platform launcher for the local Jura panel (macOS, Linux, Windows).

    python run.py                      # real machine (credential "JuraE8")
    python run.py --simulator          # built-in simulator, nothing reaches the machine
    python run.py pair 192.168.68.113  # pair this computer (press OK on the machine)

Uses only the standard library and keeps running on old Pythons long enough to
explain what is missing. On every start it:

1. detects the OS (macOS / Linux / Windows),
2. finds a Python >= 3.11 (this one, ``py -3.x`` on Windows, Homebrew on macOS),
3. creates ``.venv`` (or rebuilds it when broken, e.g. copied from another OS),
4. installs ``requirements.txt`` and reinstalls when that file changes,
5. installs the optional ``requirements-ble.txt`` (Bluetooth for the setup wizard);
   a failure there only prints a note, the panel starts without Bluetooth,
6. starts ``python -m server.app`` from the venv with the given arguments.

It never installs Python or system packages itself; it prints the exact
command for this system instead.
"""

import hashlib
import os
import platform
import shutil
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.abspath(__file__))
VENV = os.path.join(ROOT, ".venv")
REQUIREMENTS = os.path.join(ROOT, "requirements.txt")
STAMP = os.path.join(VENV, ".requirements.sha256")
BLE_REQUIREMENTS = os.path.join(ROOT, "requirements-ble.txt")
BLE_STAMP = os.path.join(VENV, ".requirements-ble.sha256")
BLE_RETRY_SECONDS = 24 * 3600  # after a failed install (e.g. offline), try again a day later
MIN_VERSION = (3, 11)
CANDIDATE_MINORS = (14, 13, 12, 11)

SYSTEM = platform.system()  # "Darwin", "Linux", "Windows"
IS_WINDOWS = SYSTEM == "Windows"
IS_MAC = SYSTEM == "Darwin"
IS_LINUX = SYSTEM == "Linux"
OS_LABEL = {"Darwin": "macOS", "Linux": "Linux", "Windows": "Windows"}.get(SYSTEM, SYSTEM or "?")


for _stream in (sys.stdout, sys.stderr):  # Windows code pages mangle Polish text
    try:
        _stream.reconfigure(encoding="utf-8", errors="replace")
    except (AttributeError, ValueError):
        pass


def say(msg):
    try:
        print(msg, flush=True)
    except UnicodeEncodeError:  # legacy Windows console code page
        print(msg.encode("ascii", "replace").decode("ascii"), flush=True)


def fail(msg):
    say("")
    say("✖ " + msg)
    sys.exit(1)


# -- finding a suitable Python ------------------------------------------------
def _version_ok(cmd):
    """True when ``cmd`` (a list) is a working Python >= 3.11."""
    try:
        r = subprocess.run(
            cmd + ["-c", "import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=20,
        )
    except (OSError, subprocess.SubprocessError):
        return False
    return r.returncode == 0


def find_python():
    """A command list that runs Python >= 3.11 on this OS, or None."""
    if sys.version_info >= MIN_VERSION:
        return [sys.executable]
    candidates = []
    if IS_WINDOWS:
        candidates += [["py", "-3.%d" % m] for m in CANDIDATE_MINORS]
        candidates += [["py", "-3"], ["python"], ["python3"]]
    else:
        names = ["python3.%d" % m for m in CANDIDATE_MINORS]
        candidates += [[n] for n in names]
        if IS_MAC:  # Homebrew (Apple Silicon and Intel) and python.org installers
            for prefix in ("/opt/homebrew/bin", "/usr/local/bin",
                           "/Library/Frameworks/Python.framework/Versions/Current/bin"):
                candidates += [[os.path.join(prefix, n)] for n in names + ["python3"]]
        candidates += [["python3"], ["python"]]
    for cmd in candidates:
        exe = cmd[0]
        if not os.path.isabs(exe) and shutil.which(exe) is None:
            continue
        if _version_ok(cmd):
            return cmd
    return None


def linux_package_manager():
    """'apt', 'dnf', 'pacman', 'zypper' or None, from /etc/os-release."""
    ids = ""
    try:
        with open("/etc/os-release", encoding="utf-8") as fh:
            for line in fh:
                if line.startswith(("ID=", "ID_LIKE=")):
                    ids += " " + line.split("=", 1)[1].strip().strip('"').lower()
    except OSError:
        pass
    for key, pm in (("debian", "apt"), ("ubuntu", "apt"), ("fedora", "dnf"), ("rhel", "dnf"),
                    ("centos", "dnf"), ("arch", "pacman"), ("suse", "zypper")):
        if key in ids:
            return pm
    for pm in ("apt", "dnf", "pacman", "zypper"):
        if shutil.which(pm):
            return pm
    return None


def install_python_hint():
    if IS_WINDOWS:
        return ("Zainstaluj Pythona 3.11+:\n"
                "    winget install -e --id Python.Python.3.13\n"
                "  albo z https://www.python.org/downloads/ (zaznacz „Add python.exe to PATH”\n"
                "  oraz „py launcher”). Potem uruchom run.bat ponownie.")
    if IS_MAC:
        return ("Zainstaluj Pythona 3.11+:\n"
                "    brew install python@3.13\n"
                "  albo z https://www.python.org/downloads/macos/")
    pm = linux_package_manager()
    cmd = {
        "apt": "sudo apt install python3 python3-venv   # Ubuntu 22.04: python3.11 python3.11-venv",
        "dnf": "sudo dnf install python3.12",
        "pacman": "sudo pacman -S python",
        "zypper": "sudo zypper install python311",
    }.get(pm, "zainstaluj python3 >= 3.11 z menedżera pakietów dystrybucji")
    return "Zainstaluj Pythona 3.11+:\n    " + cmd


def venv_missing_hint(py_cmd):
    """Debian/Ubuntu ship Python without ``venv``/``ensurepip``."""
    if not IS_LINUX:
        return "Instalacja Pythona nie ma modułu venv. Zainstaluj Pythona ponownie z python.org."
    try:
        ver = subprocess.run(
            py_cmd + ["-c", "import sys; print('%d.%d' % sys.version_info[:2])"],
            capture_output=True, text=True, timeout=20,
        ).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        ver = "3"
    pm = linux_package_manager()
    if pm == "apt":
        return "Brakuje pakietu venv. Wykonaj:\n    sudo apt install python%s-venv\n  i uruchom ./run.sh ponownie." % ver
    return "Brakuje modułu venv/ensurepip. Doinstaluj go z menedżera pakietów (%s)." % (pm or "dystrybucji")


# -- virtualenv ---------------------------------------------------------------
def venv_python():
    if IS_WINDOWS:
        return os.path.join(VENV, "Scripts", "python.exe")
    return os.path.join(VENV, "bin", "python")


def venv_healthy():
    py = venv_python()
    return os.path.isfile(py) and _version_ok([py])


def requirements_hash():
    with open(REQUIREMENTS, "rb") as fh:
        return hashlib.sha256(fh.read()).hexdigest()


def create_venv():
    py_cmd = find_python()
    if py_cmd is None:
        found = "%d.%d" % sys.version_info[:2]
        fail("Potrzebny Python >= 3.11 (ten ma %s).\n  %s" % (found, install_python_hint()))
    if os.path.exists(VENV):
        say("→ Środowisko .venv jest uszkodzone albo z innego systemu, tworzę je od nowa")
        shutil.rmtree(VENV, ignore_errors=True)
    say("→ Tworzę .venv (%s)" % " ".join(py_cmd))
    r = subprocess.run(py_cmd + ["-m", "venv", VENV])
    if r.returncode != 0 or not os.path.isfile(venv_python()):
        shutil.rmtree(VENV, ignore_errors=True)
        fail(venv_missing_hint(py_cmd))


def install_requirements(force=False):
    want = requirements_hash()
    try:
        with open(STAMP, encoding="ascii") as fh:
            have = fh.read().strip()
    except OSError:
        have = ""
    if have == want and not force:
        return
    py = venv_python()
    say("→ Instaluję zależności z requirements.txt")
    pip = [py, "-m", "pip", "--disable-pip-version-check"]
    if subprocess.run(pip + ["--version"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode != 0:
        subprocess.run([py, "-m", "ensurepip", "--upgrade"])
    subprocess.run(pip + ["install", "-q", "--upgrade", "pip"])
    r = subprocess.run(pip + ["install", "-q", "-r", REQUIREMENTS])
    if r.returncode != 0:
        fail("Nie udało się zainstalować zależności (sprawdź połączenie z internetem i spróbuj ponownie).")
    with open(STAMP, "w", encoding="ascii") as fh:
        fh.write(want)


def install_ble():
    """Optional Bluetooth support. Never stops the panel from starting."""
    if not os.path.isfile(BLE_REQUIREMENTS):
        return
    with open(BLE_REQUIREMENTS, "rb") as fh:
        want = hashlib.sha256(fh.read()).hexdigest()
    try:
        with open(BLE_STAMP, encoding="ascii") as fh:
            have = fh.read().split()
    except OSError:
        have = []
    if have[:1] == [want]:
        return
    if len(have) == 3 and have[0] == "failed" and have[1] == want:
        try:
            if time.time() - float(have[2]) < BLE_RETRY_SECONDS:
                return
        except ValueError:
            pass
    say("→ Instaluję obsługę Bluetooth dla kreatora konfiguracji (requirements-ble.txt)")
    pip = [venv_python(), "-m", "pip", "--disable-pip-version-check", "--retries", "1", "--timeout", "15"]
    r = subprocess.run(pip + ["install", "-q", "-r", BLE_REQUIREMENTS])
    ok = r.returncode == 0 and subprocess.run(
        [venv_python(), "-c", "import bleak"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    ).returncode == 0
    with open(BLE_STAMP, "w", encoding="ascii") as fh:
        fh.write(want if ok else "failed %s %d" % (want, time.time()))
    if not ok:
        say("  Nie udało się zainstalować obsługi Bluetooth. Panel działa bez niej; kreator pokaże powód.")
        say("  Kolejna próba przy starcie za 24 h albo po usunięciu pliku %s." % os.path.relpath(BLE_STAMP, ROOT))


def ensure_env():
    if not venv_healthy():
        create_venv()
    install_requirements()
    # A half-finished install (e.g. interrupted pip) leaves the stamp missing,
    # but a stamp with a broken package is possible too: verify the import.
    probe = subprocess.run([venv_python(), "-c", "import jura_connect"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if probe.returncode != 0:
        install_requirements(force=True)
    install_ble()


# -- running ------------------------------------------------------------------
def run(cmd):
    env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8")
    if IS_WINDOWS:
        # os.exec* on Windows spawns a detached child and breaks Ctrl+C.
        try:
            return subprocess.call(cmd, cwd=ROOT, env=env)
        except KeyboardInterrupt:
            return 0
    os.chdir(ROOT)
    os.execve(cmd[0], cmd, env)
    return 0  # not reached


def main(argv):
    say("☕ Jura panel: system %s (%s), Python %s" % (OS_LABEL, platform.machine() or "?", platform.python_version()))
    ensure_env()
    py = venv_python()
    if argv[:1] == ["pair"]:
        if len(argv) < 2:
            fail("Podaj IP ekspresu, np. %s pair 192.168.68.113" % ("run.bat" if IS_WINDOWS else "./run.sh"))
        ip, rest = argv[1], argv[2:]
        return run([py, "-m", "jura_connect", "pair", ip, "--name", "JuraE8",
                    "--machine-type", "EF1120", "--timeout", "300"] + rest)
    return run([py, "-m", "server.app"] + argv)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
