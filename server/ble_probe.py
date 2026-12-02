"""Read-only Bluetooth LE scan, run in its own process by ``server.provision``.

    python -m server.ble_probe --timeout 6

Prints one JSON object on stdout:

* ``{"ok": true, "devices": [...]}``: what nearby devices advertise
  (name, address, signal, advertised services, manufacturer ids);
* ``{"ok": false, "kind": "missing" | "off" | "denied" | "no_adapter" | "timeout" | "error", "detail": "..."}``.

``timeout``: the Bluetooth stack never answered. On macOS this is what happens while
the system waits for (or silently withholds) the Bluetooth permission.

It only listens to advertisements: it never connects to a device and never writes.
It runs in a separate process because on macOS a process without the Bluetooth
permission can be terminated by the system, and that must not take the panel down.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import sys
from typing import Any

# Seconds on top of the scan time for the Bluetooth stack to come up.
STARTUP_GRACE = 6.0

# Order matters: the first pattern that matches the library's message wins.
_KINDS = (
    ("denied", re.compile(r"authori[sz]|permission|denied|not allowed|unauthori[sz]ed", re.I)),
    ("off", re.compile(r"turned off|powered off|not powered|poweredoff|NotReady|radio is off|is off", re.I)),
    ("no_adapter", re.compile(r"no (bluetooth )?adapter|adapter .*not found|no powered bluetooth|unsupported", re.I)),
)


def classify(detail: str) -> str:
    for kind, pattern in _KINDS:
        if pattern.search(detail):
            return kind
    return "error"


def _device(dev: Any, adv: Any) -> dict[str, Any]:
    name = (getattr(adv, "local_name", None) or getattr(dev, "name", None) or "").strip()
    return {
        "id": str(dev.address),
        "name": name,
        "rssi": getattr(adv, "rssi", None),
        "services": sorted(str(u) for u in (getattr(adv, "service_uuids", None) or [])),
        "manufacturer": sorted(int(k) for k in (getattr(adv, "manufacturer_data", None) or {})),
    }


async def _scan(timeout: float) -> list[dict[str, Any]]:
    from bleak import BleakScanner

    found = await BleakScanner.discover(timeout=timeout, return_adv=True)
    devices = [_device(dev, adv) for dev, adv in found.values()]
    devices.sort(key=lambda d: (d["rssi"] is None, -(d["rssi"] or 0)))
    return devices


def run(timeout: float) -> dict[str, Any]:
    try:
        import bleak  # noqa: F401
    except ImportError as exc:
        return {"ok": False, "kind": "missing", "detail": str(exc)}
    # Startup can hang forever when the OS holds the permission back: give up on our own.
    limit = timeout + STARTUP_GRACE
    try:
        return {"ok": True, "devices": asyncio.run(asyncio.wait_for(_scan(timeout), limit))}
    except (asyncio.TimeoutError, TimeoutError):
        return {"ok": False, "kind": "timeout", "detail": f"no answer from Bluetooth in {limit:.0f} s"}
    except Exception as exc:  # the backend's own error types differ per OS
        detail = f"{type(exc).__name__}: {exc}"
        return {"ok": False, "kind": classify(detail), "detail": detail}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Read-only BLE scan (JSON on stdout)")
    parser.add_argument("--timeout", type=float, default=6.0)
    args = parser.parse_args(argv)
    result = run(max(0.5, min(args.timeout, 20.0)))
    sys.stdout.write(json.dumps(result, ensure_ascii=False) + "\n")
    sys.stdout.flush()
    return 0


if __name__ == "__main__":
    sys.exit(main())
