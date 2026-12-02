"""Read-only Bluetooth reconnaissance of the JURA WiFi Connect V2 module (setup wizard, stage E).

Finds the module without knowing its name, by comparing two scans:

    python tools/ble_recon.py scan --seconds 30 --out recon/baseline.json     # machine in normal mode
    python tools/ble_recon.py scan --seconds 30 --out recon/connect.json      # machine in "connect J.O.E." mode
    python tools/ble_recon.py diff recon/baseline.json recon/connect.json     # what appeared = candidates

Then lists what the candidate offers:

    python tools/ble_recon.py inspect <address> --out recon/gatt.json

``scan`` only listens to advertisements. ``inspect`` connects and lists GATT services,
characteristics (with their properties) and descriptors; it reads values only of the
standard Device Information service (0x180A) and the GAP device name. This tool has
no code path that writes to a device.

Run it with the project's venv (bleak comes from requirements-ble.txt):
``.venv/bin/python tools/ble_recon.py ...``
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
import time
from pathlib import Path
from typing import Any

# Values safe to read: standard, static identity data.
READABLE = {
    "00002a00-0000-1000-8000-00805f9b34fb",  # device name
    "00002a24-0000-1000-8000-00805f9b34fb",  # model number
    "00002a25-0000-1000-8000-00805f9b34fb",  # serial number
    "00002a26-0000-1000-8000-00805f9b34fb",  # firmware revision
    "00002a27-0000-1000-8000-00805f9b34fb",  # hardware revision
    "00002a28-0000-1000-8000-00805f9b34fb",  # software revision
    "00002a29-0000-1000-8000-00805f9b34fb",  # manufacturer name
}


def _adv(dev: Any, adv: Any) -> dict[str, Any]:
    return {
        "address": str(dev.address),
        "name": (adv.local_name or dev.name or ""),
        "rssi": adv.rssi,
        "tx_power": adv.tx_power,
        "services": sorted(str(u) for u in adv.service_uuids or []),
        "manufacturer": {str(k): bytes(v).hex() for k, v in (adv.manufacturer_data or {}).items()},
        "service_data": {str(k): bytes(v).hex() for k, v in (adv.service_data or {}).items()},
    }


async def scan(seconds: float) -> dict[str, Any]:
    from bleak import BleakScanner

    seen: dict[str, dict[str, Any]] = {}

    def on_adv(dev: Any, adv: Any) -> None:
        rec = _adv(dev, adv)
        old = seen.get(rec["address"])
        rec["count"] = (old["count"] + 1) if old else 1
        # Keep the richest name/data seen; advertisements and scan responses alternate.
        if old:
            rec["name"] = rec["name"] or old["name"]
            for k in ("manufacturer", "service_data"):
                rec[k] = {**old[k], **rec[k]}
            rec["services"] = sorted(set(old["services"]) | set(rec["services"]))
        seen[rec["address"]] = rec

    async with BleakScanner(detection_callback=on_adv):
        await asyncio.sleep(seconds)
    devices = sorted(seen.values(), key=lambda d: -(d["rssi"] or -999))
    return {"at": time.strftime("%Y-%m-%d %H:%M:%S"), "seconds": seconds, "devices": devices}


def diff(base: dict[str, Any], now: dict[str, Any]) -> list[dict[str, Any]]:
    """Devices in ``now`` that ``base`` did not have, or whose name/services/data changed."""
    old = {d["address"]: d for d in base["devices"]}
    out = []
    for d in now["devices"]:
        o = old.get(d["address"])
        if o is None:
            out.append({**d, "why": "new"})
        elif (o["name"], o["services"], o["manufacturer"], o["service_data"]) != (
            d["name"], d["services"], d["manufacturer"], d["service_data"]
        ):
            out.append({**d, "why": "changed", "before": {k: o[k] for k in ("name", "services", "manufacturer", "service_data")}})
    return out


async def inspect(address: str, timeout: float) -> dict[str, Any]:
    from bleak import BleakClient

    result: dict[str, Any] = {"address": address, "at": time.strftime("%Y-%m-%d %H:%M:%S"), "services": []}
    async with BleakClient(address, timeout=timeout) as client:
        result["mtu"] = getattr(client, "mtu_size", None)
        for svc in client.services:
            s = {"uuid": svc.uuid, "description": svc.description, "characteristics": []}
            for ch in svc.characteristics:
                c = {
                    "uuid": ch.uuid,
                    "description": ch.description,
                    "properties": list(ch.properties),
                    "descriptors": [{"uuid": d.uuid, "description": d.description} for d in ch.descriptors],
                }
                if ch.uuid in READABLE and "read" in ch.properties:
                    try:
                        raw = bytes(await client.read_gatt_char(ch))
                        c["value_hex"] = raw.hex()
                        c["value_text"] = raw.decode("utf-8", "replace")
                    except Exception as exc:  # noqa: BLE001
                        c["read_error"] = f"{type(exc).__name__}: {exc}"
                s["characteristics"].append(c)
            result["services"].append(s)
    return result


def _save(data: Any, out: str | None) -> None:
    text = json.dumps(data, ensure_ascii=False, indent=2)
    if out:
        Path(out).parent.mkdir(parents=True, exist_ok=True)
        Path(out).write_text(text + "\n", encoding="utf-8")
        print(f"saved {out}", file=sys.stderr)
    else:
        print(text)


def _print_devices(devices: list[dict[str, Any]]) -> None:
    for d in devices:
        extra = f" ({d['why']})" if "why" in d else ""
        print(f"{d['rssi']:>5} dBm  {d['address']}  {d['name'] or '-'}{extra}")
        if d["services"]:
            print(f"           services: {', '.join(d['services'])}")
        for k, v in d["manufacturer"].items():
            print(f"           manufacturer {k} (0x{int(k):04x}): {v}")
        for k, v in d["service_data"].items():
            print(f"           service data {k}: {v}")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("scan", help="listen to advertisements")
    s.add_argument("--seconds", type=float, default=30)
    s.add_argument("--out")
    d = sub.add_parser("diff", help="what appeared or changed between two scans")
    d.add_argument("base")
    d.add_argument("now")
    i = sub.add_parser("inspect", help="list GATT services and characteristics (no writes)")
    i.add_argument("address")
    i.add_argument("--timeout", type=float, default=20)
    i.add_argument("--out")
    a = ap.parse_args(argv)

    if a.cmd == "scan":
        data = asyncio.run(scan(a.seconds))
        _print_devices(data["devices"])
        _save(data, a.out)
    elif a.cmd == "diff":
        base = json.loads(Path(a.base).read_text(encoding="utf-8"))
        now = json.loads(Path(a.now).read_text(encoding="utf-8"))
        found = diff(base, now)
        _print_devices(found)
        print(f"{len(found)} new or changed of {len(now['devices'])}", file=sys.stderr)
    else:
        _save(asyncio.run(inspect(a.address, a.timeout)), a.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
