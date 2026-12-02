"""Setup wizard back end: Bluetooth check, read-only BLE scan and WiFi provisioning.

Two transports:

* :class:`BleakTransport` (the real one): checks Bluetooth and lists what nearby
  devices advertise, through ``server.ble_probe`` in a child process. It cannot send
  WiFi details yet: the protocol the WiFi Connect V2 module uses for that is unknown
  (see the plan's stage E), so ``can_provision`` is False and the wizard sends the
  user to the J.O.E. app instead. It never connects to a device and never writes.
* :class:`SimulatedTransport` (``--simulate-setup``): a fake module for tests and
  screenshots. After "provisioning" it starts the jura-connect simulator on this
  computer, so the wizard's pairing step runs for real against it.

The WiFi password goes from the request straight to the transport. It is never
stored, logged, put in a job or returned by the API.
"""

from __future__ import annotations

import json
import platform
import re
import socket
import subprocess
import sys
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Callable

from .gateway import Gateway, Job
from .messages import coded


class ProvisionError(RuntimeError):
    """A setup step failed; carries a message code for the panel."""


_ROOT = Path(__file__).resolve().parent.parent

SCAN_SECONDS = 6.0
CHECK_SECONDS = 1.5
STATUS_TTL = 120.0  # seconds a Bluetooth check stays valid
FIND_SECONDS = 90.0  # how long the module gets to join WiFi and show up on the network

# Names a JURA module is likely to advertise. A guess for sorting only: the panel never
# claims a device *is* the machine, the real advertisement is still unknown.
_LIKELY = re.compile(r"jura|j\.o\.e|wifi ?connect|smart ?connect", re.I)


def os_key() -> str:
    return {"darwin": "macos", "win32": "windows"}.get(sys.platform, "linux")


# ---------------------------------------------------------------------------
# this computer's WiFi network, as a hint for the form (best effort)
# ---------------------------------------------------------------------------
def _run(cmd: list[str]) -> str:
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=3).stdout
    except (OSError, subprocess.SubprocessError):
        return ""


def wifi_hint() -> dict[str, Any] | None:
    """``{"ssid", "channel", "band"}`` of the computer's WiFi, or None when unknown.

    macOS hides the name from apps without the location permission (``<redacted>``);
    then there is simply no hint.
    """
    ssid, channel = "", None
    key = os_key()
    if key == "macos":
        ports = _run(["networksetup", "-listallhardwareports"])
        dev = re.search(r"Hardware Port: Wi-Fi\s*\nDevice: (\S+)", ports)
        if dev:
            summary = _run(["ipconfig", "getsummary", dev.group(1)])
            m = re.search(r"^\s*SSID : (.+)$", summary, re.M)
            ssid = m.group(1).strip() if m else ""
            ch = re.search(r"^\s*(?:Channel|CHANNEL) : (\d+)", summary, re.M)
            channel = int(ch.group(1)) if ch else None
    elif key == "windows":
        out = _run(["netsh", "wlan", "show", "interfaces"])
        m = re.search(r"^\s*SSID\s*:\s*(.+)$", out, re.M)
        ssid = m.group(1).strip() if m else ""
        ch = re.search(r"^\s*Channel\s*:\s*(\d+)", out, re.M)
        channel = int(ch.group(1)) if ch else None
    else:
        out = _run(["nmcli", "-t", "-f", "ACTIVE,SSID,CHAN", "dev", "wifi"])
        for line in out.splitlines():
            parts = line.split(":")
            if len(parts) >= 3 and parts[0] == "yes":
                ssid, channel = parts[1], int(parts[2]) if parts[2].isdigit() else None
                break
    if not ssid or ssid.startswith("<"):
        return None
    band = None if channel is None else ("5" if channel > 14 else "2.4")
    return {"ssid": ssid, "channel": channel, "band": band}


# ---------------------------------------------------------------------------
# transports
# ---------------------------------------------------------------------------
class BleakTransport:
    """Real Bluetooth through bleak, in a child process. Read only."""

    name = "bluetooth"
    can_provision = False

    def __init__(self, python: str | None = None) -> None:
        self.python = python or sys.executable

    def scan(self, seconds: float) -> dict[str, Any]:
        cmd = [self.python, "-m", "server.ble_probe", "--timeout", str(seconds)]
        # The probe gives up on its own (scan + 6 s); this is the backstop.
        try:
            out = subprocess.run(cmd, capture_output=True, text=True, timeout=seconds + 15,
                                 cwd=str(_ROOT))
        except subprocess.TimeoutExpired:
            return {"ok": False, "kind": "timeout", "detail": f"no answer in {seconds + 15:.0f} s"}
        except OSError as exc:
            return {"ok": False, "kind": "error", "detail": str(exc)}
        try:
            return json.loads(out.stdout.strip().splitlines()[-1])
        except (ValueError, IndexError):
            # No JSON: the process died (e.g. killed by the OS for lack of permission).
            tail = (out.stderr or "").strip().splitlines()[-1:] or [f"exit code {out.returncode}"]
            kind = "denied" if out.returncode in (-6, -9, 134, 137) and os_key() == "macos" else "error"
            return {"ok": False, "kind": kind, "detail": tail[0][:300]}

    def provision(self, device: str, ssid: str, password: str, cancelled: Callable[[], bool]) -> None:
        raise coded(ProvisionError, "prov_unsupported")

    def find_on_network(self, device: str, seconds: float, cancelled: Callable[[], bool]) -> str | None:
        return None


class SimulatedTransport:
    """A fake WiFi Connect V2 module: scan, "provision", then a simulator on this computer."""

    name = "simulated"
    can_provision = True
    DEVICES = [
        {"id": "SIM-JURA-E8", "name": "JURA E8", "rssi": -54, "services": [], "manufacturer": []},
        {"id": "SIM-PHONE", "name": "Phone", "rssi": -61, "services": [], "manufacturer": [76]},
        {"id": "SIM-SPEAKER", "name": "Speaker", "rssi": -78, "services": [], "manufacturer": []},
    ]

    def __init__(self, behaviour: str = "ok", find_seconds: float = 8.0) -> None:
        self.behaviour = behaviour  # ok | no-bluetooth | join-fail
        self.find_seconds = find_seconds
        self._sim: Any = None
        self._lock = threading.Lock()

    def scan(self, seconds: float) -> dict[str, Any]:
        if self.behaviour == "no-bluetooth":
            return {"ok": False, "kind": "off", "detail": "simulated: Bluetooth is turned off"}
        time.sleep(min(seconds, 1.5))
        return {"ok": True, "devices": [dict(d) for d in self.DEVICES]}

    def provision(self, device: str, ssid: str, password: str, cancelled: Callable[[], bool]) -> None:
        if device not in {d["id"] for d in self.DEVICES}:
            raise coded(ProvisionError, "prov_device_gone")
        for _ in range(15):  # "writing" for 1.5 s
            if cancelled():
                return
            time.sleep(0.1)

    def find_on_network(self, device: str, seconds: float, cancelled: Callable[[], bool]) -> str | None:
        deadline = time.monotonic() + min(seconds, self.find_seconds)
        if self.behaviour == "join-fail":
            while time.monotonic() < deadline and not cancelled():
                time.sleep(0.2)
            return None
        time.sleep(1.5)
        return None if cancelled() else self._start_simulator()

    def _start_simulator(self) -> str:
        from jura_connect.simulator import Simulator, SimulatorConfig

        with self._lock:
            if self._sim is None:
                self._sim = Simulator(SimulatorConfig(name="JURA E8", allow_brew=True,
                                                      brew_progress_steps=6, brew_progress_interval=0.8))
                self._sim.start()
            host, port = self._sim.address
        return f"{host}:{port}"




# ---------------------------------------------------------------------------
# the wizard's server side
# ---------------------------------------------------------------------------
class Setup:
    def __init__(self, transport: BleakTransport | SimulatedTransport, gateway: Gateway) -> None:
        self.transport = transport
        self.gateway = gateway
        # Simulation only for now: with the real module the wizard stays hidden and its API refuses.
        self.enabled = transport.can_provision
        self._bt: dict[str, Any] | None = None  # last Bluetooth result
        self._bt_at = 0.0
        self._wifi: dict[str, Any] | None = None
        self._checking = False
        self._probe_lock = threading.Lock()  # one Bluetooth probe at a time
        self._job_lock = threading.Lock()
        self._job: Job | None = None

    def simulated_machine(self) -> str | None:
        """Address of the machine the simulated module brought online, if any."""
        sim = getattr(self.transport, "_sim", None)
        if sim is None:
            return None
        host, port = sim.address
        return f"{host}:{port}"

    # -- status (cached, never blocks the request) ------------------------------
    def status(self, refresh: bool = False) -> dict[str, Any]:
        stale = self._bt is None or time.monotonic() - self._bt_at > STATUS_TTL
        if (refresh or stale) and not self._checking:
            self._checking = True
            threading.Thread(target=self._check, daemon=True).start()
        return {
            "state": "checking" if self._checking else "ready",
            "host": socket.gethostname().removesuffix(".local"),
            "os": os_key(),
            "os_name": platform.system(),
            "transport": self.transport.name,
            "can_provision": self.transport.can_provision,
            "bluetooth": self._bt,
            "wifi": self._wifi,
            "paired": self.gateway.paired,
        }

    def _check(self) -> None:
        try:
            self._wifi = wifi_hint() if self.transport.name != "simulated" else {
                "ssid": "Dom", "channel": 6, "band": "2.4"}
            self._remember(self._probe(CHECK_SECONDS))
        finally:
            self._checking = False

    def _probe(self, seconds: float) -> dict[str, Any]:
        with self._probe_lock:
            return self.transport.scan(seconds)

    def _remember(self, result: dict[str, Any]) -> None:
        if result.get("ok"):
            self._bt = {"available": True, "kind": "ok"}
        else:
            self._bt = {"available": False, "kind": result.get("kind", "error"),
                        "detail": str(result.get("detail") or "")[:300]}
        self._bt_at = time.monotonic()

    # -- scan ------------------------------------------------------------------------
    def scan(self) -> list[dict[str, Any]]:
        result = self._probe(SCAN_SECONDS)
        self._remember(result)
        if not result.get("ok"):
            kind = result.get("kind", "error")
            raise coded(ProvisionError, f"ble_{kind}" if kind != "error" else "ble_error",
                        detail=result.get("detail") or "")
        devices = []
        for d in result.get("devices", []):
            name = str(d.get("name") or "")
            devices.append({
                "id": str(d.get("id")),
                "name": name,
                "rssi": d.get("rssi"),
                "likely": bool(_LIKELY.search(name)),
                "services": [str(s) for s in d.get("services") or []][:8],
                "manufacturer": [int(m) for m in d.get("manufacturer") or []][:4],
            })
        # Likely machines first, then named devices by signal; unnamed ones last.
        devices.sort(key=lambda d: (not d["likely"], not d["name"], -(d["rssi"] or -999)))
        return devices[:40]

    # -- provisioning ------------------------------------------------------------------
    def start_provision(self, device: str, ssid: str, password: str) -> Job:
        if not self.transport.can_provision:
            raise coded(ProvisionError, "prov_unsupported")
        with self._job_lock:
            if self._job is not None and self._job.state in ("queued", "running"):
                raise coded(ProvisionError, "prov_busy")
            # Only what the panel may show: no password, not even its length.
            job = Job(id=uuid.uuid4().hex[:12], kind="provision", title="WiFi")
            job.state = "running"
            job.say("prov_sending")
            job.frames.append({"step": "sending", "t": time.time()})
            self._job = job
            self.gateway.register_job(job)
        threading.Thread(target=self._worker, args=(job, device, ssid, password), daemon=True).start()
        return job

    def _worker(self, job: Job, device: str, ssid: str, password: str) -> None:
        cancelled = lambda: job.cancel_requested  # noqa: E731
        try:
            self.transport.provision(device, ssid, password, cancelled)
            del password  # nothing below needs it
            if cancelled():
                job.state = "cancelled"
                job.say("prov_cancelled")
                return
            job.say("prov_joining", ssid=ssid)
            job.frames.append({"step": "joining", "t": time.time()})
            time.sleep(0.5)
            job.say("prov_discovering")
            job.frames.append({"step": "discovering", "t": time.time()})
            address = self.transport.find_on_network(device, FIND_SECONDS, cancelled)
            if cancelled():
                job.state = "cancelled"
                job.say("prov_cancelled")
            elif address is None:
                job.state = "error"
                job.say("prov_not_found")
            else:
                job.state = "done"
                job.say("prov_found", address=address)
        except Exception as exc:  # coded errors keep their code, the rest shows type and text
            job.state = "error"
            job.say_exc(exc)
        finally:
            job.finished_at = time.time()


def make_transport(simulate: str | None) -> BleakTransport | SimulatedTransport:
    return SimulatedTransport(simulate) if simulate else BleakTransport()
