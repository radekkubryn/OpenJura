"""Local web app for a Jura coffee machine (Smart Connect WiFi dongle).

    python -m server.app                 # real machine from the credential store
    python -m server.app --simulator     # in-process simulator, nothing touches the machine

Listens on every interface by default (``--host 127.0.0.1`` limits it to this
computer) and prints the addresses it can be reached on. Because this server
can brew coffee and rewrite the dongle's WiFi:

* only clients from loopback / private LAN / link-local addresses are served
  (VPN carrier-grade NAT 100.64/10 and public addresses get 403);
* the ``Host`` header must be ``localhost``, an IP literal or this computer's
  own name — blocks DNS rebinding;
* every state-changing request must carry ``X-Jura-App: 1`` — a custom header
  forces a CORS preflight, which this server never answers, so other web pages
  cannot drive it (CSRF).
"""

from __future__ import annotations

import argparse
import ipaddress
import json
import mimetypes
import re
import socket
import subprocess
import sys
import threading
import time
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from jura_connect import (
    CommandError,
    CredentialStore,
    DestructiveCommandError,
    MachineCredentials,
    discovery,
)

from .gateway import DEFAULT_PORT, BusyError, Gateway, Job, NotPairedError
from . import messages
from .backup import BackupManager
from .history import HistoryStore
from .meter import AlertLog, BeanStore, WearLog
from .schedule import MAX_AHEAD_SECONDS, MIN_AHEAD_SECONDS, LATE_LIMIT_SECONDS, TICK_SECONDS, ScheduleStore
from .messages import coded
from .profiles import ProfileStore, ValidationError
from .provision import ProvisionError, Setup, make_transport

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
DATA = ROOT / "data"

IS_WINDOWS = sys.platform == "win32"

# Python on Windows fills ``mimetypes`` from the registry, where ``.js`` is
# often ``text/plain`` — browsers then refuse to run the scripts and the panel
# stays blank. Pin the types the SPA needs so every OS serves the same thing.
for _ext, _type in {
    ".html": "text/html",
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".css": "text/css",
    ".svg": "image/svg+xml",
    ".json": "application/json",
    ".webmanifest": "application/manifest+json",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}.items():
    mimetypes.add_type(_type, _ext)


def _utf8_console() -> None:
    """Windows consoles default to cp1252/cp852 and crash on ``☕`` or Polish text."""
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[union-attr]
        except (AttributeError, ValueError):
            pass


class App:
    def __init__(
        self,
        gateway: Gateway,
        profiles: ProfileStore,
        port: int,
        credentials: CredentialStore | None = None,
        history: HistoryStore | None = None,
        schedules: ScheduleStore | None = None,
    ) -> None:
        self.gateway = gateway
        # main() swaps in the simulated module for --simulate-setup.
        self.setup = Setup(make_transport(None), gateway)
        self.profiles = profiles
        self.history = history
        self.schedules = schedules
        # Set by main(): what the panel learns over time, and the daily backups.
        self.alerts: AlertLog | None = None
        self.wear: WearLog | None = None
        self.beans: BeanStore | None = None
        self.backups: BackupManager | None = None
        self.port = port
        self.credentials = credentials
        self.host_names = _own_names()
        self.catalogue = gateway.catalogue()
        self.products = {p["name"]: p for p in self.catalogue["products"]["products"]}
        self.device: dict[str, Any] = {}
        # Last machine status the panel saw, so every view can warn about
        # "no beans" etc. without a machine round-trip of its own.
        self.machine_status: dict[str, Any] = {"alerts": [], "at": None}
        self._status_refreshing = False
        gateway.on_job_done(self._record_job)

    # -- coffees scheduled for later --------------------------------------------
    def start_scheduler(self) -> None:
        if self.schedules is not None:
            threading.Thread(target=self._scheduler_loop, name="schedule", daemon=True).start()

    def _scheduler_loop(self) -> None:
        while True:
            try:
                self.scheduler_tick()
            except Exception as exc:  # noqa: BLE001 - the loop must survive anything
                sys.stderr.write(f"schedule: {exc}\n")
            time.sleep(TICK_SECONDS)

    def scheduler_tick(self, now: float | None = None) -> None:
        """Brew every plan that is due. Busy machine: retry next tick, until the plan is too late."""
        now = time.time() if now is None else now
        for plan in self.schedules.list():
            if plan["at"] > now:
                break
            if now - plan["at"] > LATE_LIMIT_SECONDS:
                if self.schedules.remove(plan["id"]):
                    self._history_failed(plan, now, "schedule_missed")
                continue
            meta = {
                "title": plan.get("title"),
                "profile_id": plan.get("profile_id"),
                "drink_id": plan.get("drink_id"),
                "scheduled": True,
            }
            try:
                args = self.brew_args(plan["product"], plan.get("params") or {}, plan.get("preselections") or [])
                meta["args"] = args
                self.gateway.start_brew(plan["product"], args, meta)
            except BusyError:
                continue  # another brew is running: try again in a moment
            except Exception as exc:  # noqa: BLE001 - not paired, bad recipe, offline
                if self.schedules.remove(plan["id"]):
                    self._history_failed(plan, now, "schedule_failed", detail=str(exc))
                continue
            self.schedules.remove(plan["id"])

    def _history_failed(self, plan: dict[str, Any], now: float, code: str, **params: Any) -> None:
        sys.stderr.write(f"schedule: {messages.text(code, title=plan.get('title'), **params)}\n")
        if not self.history:
            return
        profile = self.profiles.get(plan["profile_id"]) if plan.get("profile_id") else None
        self.history.append({
            "ts": now,
            "state": "error",
            "product": plan.get("product"),
            "title": plan.get("title"),
            "profile_id": profile["id"] if profile else None,
            "profile_name": profile["name"] if profile else None,
            "profile_emoji": profile["emoji"] if profile else None,
            "profile_color": profile["color"] if profile else None,
            "drink_id": plan.get("drink_id"),
            "scheduled": True,
            "note": code,
        })

    def _record_job(self, job: Job) -> None:
        if job.kind == "brew" and job.state == "done":
            self.profiles.record_brew(job.meta.get("profile_id"), job.meta.get("drink_id"))
            # The connection is open now: read the counters for the bean estimate and the forecast.
            threading.Thread(target=self.read_meters, name="meters", daemon=True).start()
        if job.kind == "brew" and job.state in ("done", "cancelled", "error") and self.history:
            self._record_history(job)
        if job.kind == "pair" and job.state == "done":
            # The paired model may differ from the one the server started with.
            self.catalogue = self.gateway.catalogue()
            self.products = {p["name"]: p for p in self.catalogue["products"]["products"]}
            threading.Thread(target=self.probe_device, daemon=True).start()

    def _record_history(self, job: Job) -> None:
        profile_id = job.meta.get("profile_id")
        profile = self.profiles.get(profile_id) if profile_id else None
        self.history.append(
            {
                "ts": job.finished_at or time.time(),
                "state": job.state,
                "product": job.product,
                "title": job.meta.get("title") or job.title,
                "profile_id": profile["id"] if profile else None,
                "profile_name": profile["name"] if profile else None,
                "profile_emoji": profile["emoji"] if profile else None,
                "profile_color": profile["color"] if profile else None,
                "drink_id": job.meta.get("drink_id"),
            }
        )

    # -- machine alerts --------------------------------------------------------
    STATUS_MAX_AGE = 120.0

    # -- meters: bean estimate, maintenance forecast, message log -----------------
    def read_meters(self, delay: float = 2.0) -> None:
        """After a brew: product counters (beans) and maintenance percent (forecast). Errors are ignored."""
        time.sleep(delay)
        for name in ("brews", "percent"):
            try:
                value = self.gateway.run(name, timeout=5).get("value")
            except Exception:  # noqa: BLE001 - busy, offline: the next read catches up
                return
            if isinstance(value, dict):
                self.feed_meters(name, value)

    def feed_meters(self, name: str, value: dict[str, Any]) -> None:
        if name == "brews" and self.beans and isinstance(value.get("by_name"), dict):
            self.beans.on_counters(value["by_name"])
        percent = value.get("maintenance_percent") if name == "info" else value if name == "percent" else None
        if self.wear and isinstance(percent, dict):
            self.wear.record(percent)

    def meters(self) -> dict[str, Any]:
        return {
            "forecast": self.wear.forecast() if self.wear else None,
            "beans": self.beans.summary() if self.beans else None,
        }

    def remember_status(self, status: dict[str, Any]) -> None:
        if self.alerts:
            events = self.alerts.update(list(status.get("active_alerts") or []))
            if self.beans and any(e["alert"] == "no_beans" and e["on"] for e in events):
                self.beans.machine_empty()
        self.machine_status = {
            "alerts": list(status.get("active_alerts") or []),
            "blocking": list(status.get("blocking_alerts") or []),
            "blocked_products": list(status.get("blocked_products") or []),
            "alert_processes": dict(status.get("alert_processes") or {}),
            "at": time.time(),
        }

    def refresh_status_soon(self) -> None:
        """Re-read the machine status in the background while the panel is open.

        Only over a connection that is already open (after a brew, a read, …):
        opening one can take ~10 s under the gateway lock, which would make a
        brew started meanwhile fail as "busy", and it would keep the dongle
        away from the J.O.E. app. The short timeout keeps the lock brief too.
        """
        gw = self.gateway
        at = self.machine_status.get("at") or 0
        if (
            not gw.paired
            or not gw.connected
            or self._status_refreshing
            or gw.active_job() is not None
            or time.time() - at < self.STATUS_MAX_AGE
        ):
            return
        self._status_refreshing = True

        def work() -> None:
            try:
                self.remember_status(gw.run("status", timeout=3)["value"])
            except Exception:
                # Busy or offline: try again on a later poll, not in a tight loop.
                self.machine_status["at"] = time.time() - self.STATUS_MAX_AGE / 2
            finally:
                self._status_refreshing = False

        threading.Thread(target=work, daemon=True).start()

    def save_pairing(self, creds: dict[str, Any]) -> None:
        """Persist a fresh pairing the same way ``jura-connect pair`` does."""
        if self.credentials is None:
            raise coded(RuntimeError, "no_credentials_store")
        address = creds["host"] if creds["port"] == DEFAULT_PORT else f"{creds['host']}:{creds['port']}"
        self.credentials.put(
            MachineCredentials(
                name=self.gateway.label,
                address=address,
                conn_id=creds["conn_id"],
                auth_hash=creds["auth_hash"],
                pin=creds["pin"] or None,
                machine_type=creds["machine_type"],
            )
        )

    def probe_device(self) -> None:
        if self.gateway.mode == "simulator":
            self.device = {"name": "Symulator", "fw": "simulated", "hw": self.gateway.machine_type}
            return
        if self.gateway.mode != "machine":
            self.device = {}
            return
        try:
            m = discovery.probe(self.gateway.host, timeout=3)
        except Exception:
            m = None
        if m is None:
            return
        self.device = {
            "name": m.name,
            "fw": m.fw,
            "hw": m.hw_id,
            "article": m.article_number,
            "machine_number": m.machine_number,
            "production": str(m.production_date or ""),
        }

    def brew_args(self, product: str, params: dict[str, Any], presel: list[str]) -> list[str]:
        definition = self.products.get(product)
        if definition is None:
            raise coded(ValidationError, "unknown_product", product=product)
        keys = {p["kind"]: p["cli_keys"][0] for p in definition["params"]}
        args = []
        for kind, value in params.items():
            if kind not in keys:
                raise coded(ValidationError, "param_unavailable", product=product, kind=kind)
            args.append(f"{keys[kind]}={value}")
        return args + [str(p) for p in presel]


class Handler(BaseHTTPRequestHandler):
    app: App
    server_version = "JuraLocal/1.0"

    # -- plumbing --------------------------------------------------------------
    def log_message(self, fmt: str, *args: Any) -> None:
        if "/api/" in (args[0] if args else ""):
            sys.stderr.write("%s %s\n" % (time.strftime("%H:%M:%S"), fmt % args))

    def _send(self, status: int, body: Any) -> None:
        raw = json.dumps(body, ensure_ascii=False, default=str).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _error(self, status: int, message: str, **extra: Any) -> None:
        self._send(status, {"error": message, **extra})

    def _coded(self, status: int, code: str, **params: Any) -> None:
        """An error with a message code the panel translates (server/messages.py)."""
        params = {k: str(v) for k, v in params.items()}
        self._error(status, messages.text(code, **params), code=code, params=params)

    def _exc(self, status: int, exc: BaseException, wrap: str | None = None, **extra: Any) -> None:
        """An error from an exception: its own code if it has one, else ``wrap`` around its text."""
        own = messages.fields(exc)
        if own:
            return self._error(status, str(exc), **own, **extra)
        if wrap:
            return self._coded(status, wrap, detail=exc)
        self._error(status, str(exc), **extra)

    def _host_ok(self) -> bool:
        host = (self.headers.get("Host") or "").strip().lower()
        name, sep, port = host.rpartition(":")
        if not sep or port != str(self.app.port):
            return False
        if name in self.app.host_names:
            return True
        try:  # an IP literal cannot be DNS-rebound
            ipaddress.IPv4Address(name)
            return True
        except ValueError:
            return False

    def _client_ok(self) -> bool:
        return _lan_client(self.client_address[0])

    def _body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length") or 0)
        if length > 1_000_000:  # a profile backup is the largest body, a few KB
            raise coded(ValidationError, "body_too_large")
        if not length:
            return {}
        data = json.loads(self.rfile.read(length) or b"{}")
        if not isinstance(data, dict):
            raise coded(ValidationError, "expected_object")
        return data

    def _dispatch(self, method: str) -> None:
        path = urlparse(self.path).path
        if not self._client_ok():
            return self._coded(HTTPStatus.FORBIDDEN, "lan_only")
        if not self._host_ok():
            return self._coded(HTTPStatus.FORBIDDEN, "bad_host")
        if not path.startswith("/api/"):
            return self._static(path) if method == "GET" else self._error(404, "Not found")
        if method != "GET" and self.headers.get("X-Jura-App") != "1":
            return self._coded(HTTPStatus.FORBIDDEN, "no_app_header")
        try:
            body = self._body() if method != "GET" else {}
            for pattern, verb, handler in ROUTES:
                m = re.fullmatch(pattern, path)
                if m and verb == method:
                    return handler(self, body, *m.groups())
            self._coded(404, "unknown_endpoint")
        except BusyError as exc:
            self._exc(HTTPStatus.CONFLICT, exc)
        except NotPairedError as exc:
            self._exc(HTTPStatus.SERVICE_UNAVAILABLE, exc, needs_pairing=True)
        except DestructiveCommandError as exc:
            self._exc(HTTPStatus.PRECONDITION_REQUIRED, exc, needs_confirm=True)
        except (CommandError, ValidationError, json.JSONDecodeError) as exc:
            self._exc(HTTPStatus.BAD_REQUEST, exc)
        except ProvisionError as exc:
            self._exc(HTTPStatus.CONFLICT, exc)
        except KeyError as exc:
            self._exc(HTTPStatus.NOT_FOUND, exc, wrap="not_found")
        except TimeoutError as exc:
            self._exc(HTTPStatus.GATEWAY_TIMEOUT, exc, wrap="timeout")
        except (ConnectionError, OSError) as exc:
            self._exc(HTTPStatus.BAD_GATEWAY, exc, wrap="connection")

    def do_GET(self) -> None:
        self._dispatch("GET")

    def do_POST(self) -> None:
        self._dispatch("POST")

    def do_PUT(self) -> None:
        self._dispatch("PUT")

    def do_DELETE(self) -> None:
        self._dispatch("DELETE")

    def _static(self, path: str) -> None:
        rel = "index.html" if path in ("", "/") else path.lstrip("/")
        target = (WEB / rel).resolve()
        if WEB not in target.parents or not target.is_file():
            target = WEB / "index.html"
        raw = target.read_bytes()
        ctype = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype.endswith("javascript"):
            ctype += "; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    # -- API: machine ------------------------------------------------------------
    def meta(self, _body: dict[str, Any]) -> None:
        gw = self.app.gateway
        self._send(
            200,
            {
                "mode": gw.mode,
                "paired": gw.paired,
                "can_pair": gw.mode != "simulator" or not gw.paired,
                "sim_toggle": gw.mode == "simulator",
                # The setup wizard is a simulation-only feature for now (never on a real machine).
                "setup_wizard": self.app.setup.enabled,
                "label": gw.label,
                "address": f"{gw.host}:{gw.port}" if gw.paired else "",
                "machine_type": gw.machine_type,
                "device": self.app.device,
                **self.app.catalogue,
            },
        )

    def gateway_status(self, _body: dict[str, Any]) -> None:
        self.app.refresh_status_soon()
        machine = dict(self.app.machine_status)
        # Age by the server's clock: a phone's clock may differ from this computer's.
        machine["age"] = round(time.time() - machine["at"]) if machine.get("at") else None
        self._send(200, {**self.app.gateway.status(), "machine": machine,
                         "schedules": self.app.schedules.list() if self.app.schedules else []})

    def read(self, _body: dict[str, Any], name: str) -> None:
        result = self.app.gateway.run(name, timeout=10)
        value = result.get("value")
        if isinstance(value, dict):
            status = value.get("status") if name == "info" else value if name == "status" else None
            if isinstance(status, dict):
                self.app.remember_status(status)
            self.app.feed_meters(name, value)
        self._send(200, result)

    def command(self, body: dict[str, Any]) -> None:
        name = str(body.get("name") or "")
        args = [str(a) for a in body.get("args") or []]
        if name == "brew":
            raise coded(ValidationError, "brew_via_api")
        timeout = float(body.get("timeout") or 10)
        result = self.app.gateway.run(
            name, args, allow_destructive=bool(body.get("confirm")), timeout=min(timeout, 300)
        )
        self._send(200, result)

    def brew(self, body: dict[str, Any]) -> None:
        if not body.get("confirm"):
            raise coded(DestructiveCommandError, "brew_confirm")
        product = str(body.get("product") or "")
        args = self.app.brew_args(
            product, body.get("params") or {}, list(body.get("preselections") or [])
        )
        meta = {
            "title": body.get("title"),
            "profile_id": body.get("profile_id"),
            "drink_id": body.get("drink_id"),
            "args": args,
        }
        job = self.app.gateway.start_brew(product, args, meta)
        self._send(202, job.to_dict())

    # -- API: coffees scheduled for later --------------------------------------
    def schedule_create(self, body: dict[str, Any]) -> None:
        """Keep a saved coffee for later; the server brews it at ``at`` (epoch seconds)."""
        if not body.get("confirm"):
            raise coded(DestructiveCommandError, "schedule_confirm")
        store = self.app.schedules
        if store is None:
            raise coded(ValidationError, "schedule_off")
        try:
            at = float(body.get("at"))
        except (TypeError, ValueError):
            raise coded(ValidationError, "schedule_window") from None
        now = time.time()
        if not now + MIN_AHEAD_SECONDS <= at <= now + MAX_AHEAD_SECONDS:
            raise coded(ValidationError, "schedule_window")
        product = str(body.get("product") or "")
        params = body.get("params") or {}
        presel = [str(x) for x in body.get("preselections") or []]
        # Validate the recipe now, so a bad one fails here and not at 7 in the morning.
        self.app.gateway.check_brew(product, self.app.brew_args(product, params, presel))
        profile_id = body.get("profile_id")
        profile = self.app.profiles.get(profile_id) if profile_id else None
        plan = store.add({
            "at": at,
            "product": product,
            "params": params,
            "preselections": presel,
            "title": body.get("title") or product,
            "profile_id": profile["id"] if profile else None,
            "profile_name": profile["name"] if profile else None,
            "drink_id": body.get("drink_id"),
            "created": now,
        })
        self._send(201, plan)

    def schedule_delete(self, _body: dict[str, Any], plan_id: str) -> None:
        store = self.app.schedules
        if store is None or store.remove(plan_id) is None:
            return self._coded(404, "schedule_gone")
        self._send(200, {"ok": True})

    # -- API: simulator-only test switch ----------------------------------------
    def simulator_paired(self, body: dict[str, Any]) -> None:
        """Make the built-in simulator behave as paired / unpaired. 404 for any real machine."""
        gw = self.app.gateway
        gw.set_sim_paired(bool(body.get("paired")))
        self.app.machine_status = {"alerts": [], "at": None}
        self._send(200, {"paired": gw.paired})

    # -- API: pairing ----------------------------------------------------------
    def pair_discover(self, _body: dict[str, Any]) -> None:
        """UDP broadcast scan, the same one the J.O.E. app sends. No prompt on the machine."""
        if self.app.gateway.mode == "simulator":
            address = self.app.setup.simulated_machine() if self.app.setup.enabled else None
            gw = self.app.gateway
            if address is None and not gw.paired:
                address = f"{gw.host}:{gw.port}"  # the built-in simulator itself, so "unpaired" can be paired again
            if address is None:
                raise coded(ValidationError, "sim_no_pair")
            return self._send(200, {"machines": [{"address": address, "name": "JURA E8", "fw": ""}]})
        found = []
        try:
            for m in discovery.discover(timeout=3.0):
                found.append({"address": m.address, "name": m.name, "fw": m.fw})
        except OSError as exc:
            params = {"detail": str(exc)}
            return self._send(200, {
                "machines": found,
                "warning": messages.text("scan_failed", **params),
                "warning_code": "scan_failed",
                "warning_params": params,
            })
        self._send(200, {"machines": found})

    def pair_start(self, body: dict[str, Any]) -> None:
        host, port = _parse_address(str(body.get("address") or ""))
        pin = str(body.get("pin") or "").strip()
        if pin and not re.fullmatch(r"[0-9A-Za-z]{1,16}", pin):
            raise coded(ValidationError, "pin_invalid")
        if not body.get("confirm"):
            raise coded(DestructiveCommandError, "pair_confirm")
        job = self.app.gateway.start_pairing(host, port, pin, self.app.save_pairing)
        self._send(202, job.to_dict())

    def job(self, _body: dict[str, Any], job_id: str) -> None:
        job = self.app.gateway.job(job_id)
        if job is None:
            raise KeyError(job_id)
        self._send(200, job.to_dict())

    def cancel(self, _body: dict[str, Any], job_id: str) -> None:
        job = self.app.gateway.cancel_job(job_id)
        if job is None:
            raise KeyError(job_id)
        self._send(200, job.to_dict())

    # -- API: setup wizard (Bluetooth, WiFi details) -----------------------------
    def _setup_enabled(self) -> None:
        if not self.app.setup.enabled:
            raise coded(ProvisionError, "setup_disabled")

    def setup_status(self, _body: dict[str, Any]) -> None:
        """Cached; a fresh Bluetooth check runs in the background (state "checking")."""
        self._setup_enabled()
        self._send(200, self.app.setup.status())

    def setup_check(self, _body: dict[str, Any]) -> None:
        self._setup_enabled()
        self._send(200, self.app.setup.status(refresh=True))

    def setup_scan(self, _body: dict[str, Any]) -> None:
        """Read-only BLE scan (about 6 s): what nearby devices advertise. Nothing is sent."""
        self._setup_enabled()
        self._send(200, {"devices": self.app.setup.scan()})

    def setup_provision(self, body: dict[str, Any]) -> None:
        self._setup_enabled()
        device = str(body.get("device") or "").strip()
        ssid = str(body.get("ssid") or "")
        password = body.get("password")
        password = password if isinstance(password, str) else ""
        if not device:
            raise coded(ValidationError, "prov_device_required")
        if not 1 <= len(ssid.encode("utf-8")) <= 32:
            raise coded(ValidationError, "ssid_invalid")
        if password and not 8 <= len(password) <= 63:
            raise coded(ValidationError, "password_invalid")
        if not body.get("confirm"):
            raise coded(DestructiveCommandError, "prov_confirm")
        job = self.app.setup.start_provision(device, ssid, password)
        self._send(202, job.to_dict())

    # -- API: profiles -------------------------------------------------------------
    def profiles_list(self, _body: dict[str, Any]) -> None:
        self._send(200, self.app.profiles.list())

    def profiles_create(self, body: dict[str, Any]) -> None:
        self._send(201, self.app.profiles.create(body))

    def profiles_update(self, body: dict[str, Any], pid: str) -> None:
        self._send(200, self.app.profiles.update(pid, body))

    def profiles_delete(self, _body: dict[str, Any], pid: str) -> None:
        profile, index = self.app.profiles.delete(pid)
        self._send(200, {"ok": True, "removed": profile, "index": index})

    def profiles_restore(self, body: dict[str, Any]) -> None:
        self._send(201, self.app.profiles.restore(body.get("profile"), body.get("index"), self.app.products))

    def drinks_create(self, body: dict[str, Any], pid: str) -> None:
        self._send(201, self.app.profiles.add_drink(pid, body, self.app.products))

    def drinks_update(self, body: dict[str, Any], pid: str, did: str) -> None:
        self._send(200, self.app.profiles.update_drink(pid, did, body, self.app.products))

    def drinks_delete(self, _body: dict[str, Any], pid: str, did: str) -> None:
        drink, index = self.app.profiles.delete_drink(pid, did)
        self._send(200, {"ok": True, "removed": drink, "index": index})

    def drinks_restore(self, body: dict[str, Any], pid: str) -> None:
        self._send(201, self.app.profiles.restore_drink(pid, body.get("drink"), body.get("index"), self.app.products))

    def drinks_order(self, body: dict[str, Any], pid: str) -> None:
        ids = body.get("ids")
        if not isinstance(ids, list):
            raise coded(ValidationError, "expected_ids")
        self._send(200, self.app.profiles.reorder_drinks(pid, ids))

    def profiles_export(self, _body: dict[str, Any]) -> None:
        raw = json.dumps(self.app.profiles.export(), ensure_ascii=False, indent=2).encode("utf-8")
        stamp = time.strftime("%Y-%m-%d")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Disposition", f'attachment; filename="jura-profile-{stamp}.json"')
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def profiles_import(self, body: dict[str, Any]) -> None:
        self._send(200, self.app.profiles.import_(body, self.app.products))

    # -- API: meters (forecast, beans) and the machine message log ---------------
    def meters(self, _body: dict[str, Any]) -> None:
        self._send(200, self.app.meters())

    def alerts_log(self, _body: dict[str, Any]) -> None:
        self._send(200, self.app.alerts.list() if self.app.alerts else [])

    def beans_refill(self, body: dict[str, Any]) -> None:
        grams = body.get("grams")
        if self.app.beans is None or not isinstance(grams, (int, float)) or isinstance(grams, bool) or not 10 <= grams <= 5000:
            raise coded(ValidationError, "beans_grams")
        self.app.beans.refill(grams)
        self._send(200, self.app.meters())

    def beans_factor(self, body: dict[str, Any]) -> None:
        factor = body.get("factor")
        if self.app.beans is None or not isinstance(factor, (int, float)) or isinstance(factor, bool):
            raise coded(ValidationError, "beans_factor")
        self.app.beans.set_factor(factor)
        self._send(200, self.app.meters())

    # -- API: daily backups ---------------------------------------------------------
    def backups_list(self, _body: dict[str, Any]) -> None:
        self._send(200, self.app.backups.list() if self.app.backups else [])

    def backups_create(self, _body: dict[str, Any]) -> None:
        if self.app.backups is None:
            raise coded(ValidationError, "backup_off")
        self._send(201, self.app.backups.create())

    def backups_download(self, _body: dict[str, Any], name: str) -> None:
        try:
            raw = self.app.backups.read(name) if self.app.backups else None
        except FileNotFoundError:
            raw = None
        if raw is None:
            return self._coded(404, "backup_missing")
        self.send_response(200)
        self.send_header("Content-Type", "application/zip")
        self.send_header("Content-Disposition", f'attachment; filename="openjura-{name}"')
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def backups_restore(self, body: dict[str, Any], name: str) -> None:
        if not body.get("confirm"):
            raise coded(DestructiveCommandError, "backup_confirm")
        backups = self.app.backups
        try:
            data = backups.profiles(name) if backups else None
        except (FileNotFoundError, KeyError, ValueError):
            data = None
        if data is None:
            return self._coded(404, "backup_missing")
        # Today's backup first, so the restore itself can be undone.
        backups.create()
        self._send(200, self.app.profiles.import_({"mode": "replace", "data": data}, self.app.products))

    # -- API: history ----------------------------------------------------------
    def history_list(self, _body: dict[str, Any]) -> None:
        self._send(200, self.app.history.list() if self.app.history else [])


_ID = r"([0-9a-f]{6,32})"
ROUTES = [
    (r"/api/meta", "GET", Handler.meta),
    (r"/api/gateway", "GET", Handler.gateway_status),
    (r"/api/read/(info|brews|settings|counters|percent|status)", "GET", Handler.read),
    (r"/api/command", "POST", Handler.command),
    (r"/api/brew", "POST", Handler.brew),
    (r"/api/schedule", "POST", Handler.schedule_create),
    (rf"/api/schedule/{_ID}", "DELETE", Handler.schedule_delete),
    (r"/api/simulator/paired", "POST", Handler.simulator_paired),
    (r"/api/pair/discover", "POST", Handler.pair_discover),
    (r"/api/pair", "POST", Handler.pair_start),
    (r"/api/setup/status", "GET", Handler.setup_status),
    (r"/api/setup/check", "POST", Handler.setup_check),
    (r"/api/setup/scan", "POST", Handler.setup_scan),
    (r"/api/setup/provision", "POST", Handler.setup_provision),
    (rf"/api/jobs/{_ID}", "GET", Handler.job),
    (rf"/api/jobs/{_ID}/cancel", "POST", Handler.cancel),
    (r"/api/profiles", "GET", Handler.profiles_list),
    (r"/api/profiles", "POST", Handler.profiles_create),
    (r"/api/profiles/export", "GET", Handler.profiles_export),
    (r"/api/profiles/import", "POST", Handler.profiles_import),
    (rf"/api/profiles/{_ID}/order", "PUT", Handler.drinks_order),
    (r"/api/history", "GET", Handler.history_list),
    (r"/api/meters", "GET", Handler.meters),
    (r"/api/alerts", "GET", Handler.alerts_log),
    (r"/api/beans/refill", "POST", Handler.beans_refill),
    (r"/api/beans/factor", "POST", Handler.beans_factor),
    (r"/api/backups", "GET", Handler.backups_list),
    (r"/api/backups", "POST", Handler.backups_create),
    (r"/api/backups/(\d{4}-\d{2}-\d{2}\.zip)", "GET", Handler.backups_download),
    (r"/api/backups/(\d{4}-\d{2}-\d{2}\.zip)/restore", "POST", Handler.backups_restore),
    (r"/api/profiles/restore", "POST", Handler.profiles_restore),
    (rf"/api/profiles/{_ID}/drinks/restore", "POST", Handler.drinks_restore),
    (rf"/api/profiles/{_ID}", "PUT", Handler.profiles_update),
    (rf"/api/profiles/{_ID}", "DELETE", Handler.profiles_delete),
    (rf"/api/profiles/{_ID}/drinks", "POST", Handler.drinks_create),
    (rf"/api/profiles/{_ID}/drinks/{_ID}", "PUT", Handler.drinks_update),
    (rf"/api/profiles/{_ID}/drinks/{_ID}", "DELETE", Handler.drinks_delete),
]


_CGNAT = ipaddress.IPv4Network("100.64.0.0/10")  # VPN / carrier NAT, not your LAN


def _lan_client(raw: str) -> bool:
    try:
        ip = ipaddress.ip_address(raw)
    except ValueError:
        return False
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    if ip.is_loopback or ip.is_link_local:
        return True
    return ip.is_private and not (ip.version == 4 and ip in _CGNAT)


def _own_names() -> set[str]:
    names = {"localhost"}
    host = socket.gethostname().lower().strip(".")
    if host:
        short = host.removesuffix(".local")
        names |= {short, f"{short}.local"}
    return names


def _local_ipv4() -> list[tuple[str, str]]:
    """(interface, address) for every IPv4 this computer has, best effort."""
    found: list[tuple[str, str]] = []
    if IS_WINDOWS:  # no ifconfig/ip; the resolver knows every adapter's address
        try:
            infos = socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)
        except OSError:
            infos = []
        for info in infos:
            addr = str(info[4][0])
            if ("", addr) not in found:
                found.append(("", addr))
    for cmd in () if IS_WINDOWS else (["ifconfig"], ["/sbin/ifconfig"], ["ip", "-o", "-4", "addr", "show"]):
        try:
            out = subprocess.run(cmd, capture_output=True, text=True, timeout=3).stdout
        except (OSError, subprocess.SubprocessError):
            continue
        iface = ""
        for line in out.splitlines():
            head = re.match(r"^(?:\d+:\s+)?([\w.-]+):?\s", line)
            if head and not line.startswith((" ", "\t")):
                iface = head.group(1)
            m = re.search(r"\binet (?:addr:)?(\d+\.\d+\.\d+\.\d+)", line)
            if m:
                found.append((iface, m.group(1)))
        if found:
            break
    if not found:  # no ifconfig/ip: ask the routing table for the default source
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.connect(("192.0.2.1", 9))  # TEST-NET, nothing is sent
                found.append(("", s.getsockname()[0]))
        except OSError:
            pass
    return found


def _print_urls(bind: str, port: int, mode: str) -> None:
    print(f"☕  Jura panel ({mode})", flush=True)
    print(f"   Port: {port}", flush=True)
    print(f"   Na tym komputerze: http://localhost:{port}", flush=True)
    try:
        bound = ipaddress.ip_address(bind)
    except ValueError:
        bound = None
    if bound is not None and bound.is_loopback:
        print("   Dostęp tylko z tego komputera (--host 127.0.0.1).", flush=True)
        return
    lan, skipped = [], []
    for iface, addr in _local_ipv4():
        ip = ipaddress.IPv4Address(addr)
        if ip.is_loopback:
            continue
        if bound is not None and not bound.is_unspecified and ip != bound:
            continue
        (lan if _lan_client(addr) else skipped).append((iface, addr))
    if lan:
        print("   Z innych urządzeń w tej samej sieci:", flush=True)
        for iface, addr in lan:
            print(f"     http://{addr}:{port}" + (f"   ({iface})" if iface else ""), flush=True)
    else:
        print("   Nie znalazłem adresu w sieci lokalnej.", flush=True)
    for iface, addr in skipped:
        print(f"   (pomijam {addr}{f' / {iface}' if iface else ''}: to nie jest sieć lokalna, połączenia odrzucane)", flush=True)


def _parse_address(raw: str) -> tuple[str, int]:
    """``IP`` or ``IP:port`` on the local network; anything else is refused."""
    host, _, port_s = raw.strip().partition(":")
    try:
        ip = ipaddress.IPv4Address(host)
    except ValueError:
        raise coded(ValidationError, "address_invalid") from None
    if not (ip.is_private or ip.is_loopback or ip.is_link_local):
        raise coded(ValidationError, "address_not_local")
    port = DEFAULT_PORT
    if port_s:
        if not port_s.isdigit() or not 0 < int(port_s) < 65536:
            raise coded(ValidationError, "port_invalid")
        port = int(port_s)
    return str(ip), port


def _simulator_gateway(machine_type: str) -> Gateway:
    """Start the library's in-process simulator and pair against it."""
    from jura_connect import JuraClient, load_profile
    from jura_connect.simulator import Simulator, SimulatorConfig

    sim = Simulator(
        SimulatorConfig(
            name="Symulator E8",
            allow_brew=True,
            brew_progress_steps=8,
            brew_progress_interval=0.9,
            allow_process=True,
            process_step_interval=1.0,
            pmode_writable=True,
            coffee_timer=True,
        )
    )
    sim.start()
    host, port = sim.address
    client = JuraClient(host, port=port, conn_id="jura-local-sim", profile=load_profile(machine_type))
    result = client.pair(timeout=5)
    client.close()
    gw = Gateway(
        host=host,
        port=port,
        conn_id="jura-local-sim",
        auth_hash=result.new_hash or client.auth_hash,
        pin="",
        machine_type=machine_type,
        label="Symulator",
        mode="simulator",
    )
    gw.simulator = sim  # keep a reference alive
    return gw


def main(argv: list[str] | None = None) -> int:
    _utf8_console()
    parser = argparse.ArgumentParser(description="Jura — lokalny panel ekspresu")
    parser.add_argument("--machine", default="JuraE8", help="nazwa w credentials.json")
    parser.add_argument("--store", help="ścieżka do credentials.json jura-connect")
    parser.add_argument(
        "--host",
        default="0.0.0.0",
        help="adres nasłuchu: 0.0.0.0 = wszystkie interfejsy (domyślnie), 127.0.0.1 = tylko ten komputer",
    )
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument(
        "--simulator", action="store_true", help="symulator zamiast prawdziwego ekspresu"
    )
    parser.add_argument(
        "--machine-type", default="EF1120", help="profil ekspresu (symulator i nowe parowanie)"
    )
    parser.add_argument("--data", default=str(DATA), help="katalog na profile.json i historię parzeń")
    parser.add_argument(
        "--simulate-setup",
        nargs="?",
        const="ok",
        choices=["ok", "no-bluetooth", "join-fail"],
        help="symulowany moduł WiFi w kreatorze konfiguracji (testy, zrzuty ekranu)",
    )
    args = parser.parse_args(argv)

    if args.simulator:
        gateway = _simulator_gateway(args.machine_type)
        data_file = Path(args.data) / "profiles.simulator.json"
        history_file = Path(args.data) / "history.simulator.jsonl"
        schedule_file = Path(args.data) / "schedule.simulator.json"
        suffix = ".simulator"
        credentials = None
    elif args.simulate_setup:
        # The fake module pairs with a simulator on this computer: never touch the real
        # pairing or the household's profiles. Own files, and a fresh unpaired start each time.
        store_path = Path(args.store) if args.store else Path(args.data) / "credentials.simulate.json"
        if not args.store:
            store_path.unlink(missing_ok=True)
        credentials = CredentialStore(store_path)
        gateway = Gateway.from_store(args.machine, credentials, args.machine_type)
        data_file = Path(args.data) / "profiles.simulate.json"
        history_file = Path(args.data) / "history.simulate.jsonl"
        schedule_file = Path(args.data) / "schedule.simulate.json"
        suffix = ".simulate"
    else:
        credentials = CredentialStore(args.store) if args.store else CredentialStore()
        gateway = Gateway.from_store(args.machine, credentials, args.machine_type)
        data_file = Path(args.data) / "profiles.json"
        history_file = Path(args.data) / "history.jsonl"
        schedule_file = Path(args.data) / "schedule.json"
        suffix = ""

    app = App(
        gateway, ProfileStore(data_file), args.port, credentials, HistoryStore(history_file), ScheduleStore(schedule_file)
    )
    # The wizard's simulated WiFi module: in the built-in simulator, or on request (--simulate-setup).
    simulate = args.simulate_setup or ("ok" if args.simulator else None)
    app.setup = Setup(make_transport(simulate), gateway)
    data_dir = Path(args.data)
    app.alerts = AlertLog(data_dir / f"alerts{suffix}.jsonl")
    app.wear = WearLog(data_dir / f"wear{suffix}.jsonl")
    app.beans = BeanStore(data_dir / f"beans{suffix}.json")
    app.backups = BackupManager(
        data_dir / f"backups{suffix.replace('.', '-')}",
        {
            "profiles.json": data_file,
            "history.jsonl": history_file,
            "schedule.json": schedule_file,
            "beans.json": app.beans.path,
            "alerts.jsonl": app.alerts.path,
            "wear.jsonl": app.wear.path,
        },
    )
    app.backups.start(lambda exc: sys.stderr.write(f"backup: {exc}\n"))
    app.probe_device()
    app.start_scheduler()
    Handler.app = app
    try:
        server = ThreadingHTTPServer((args.host, args.port), Handler)
    except OSError as exc:
        print(f"Nie mogę nasłuchiwać na {args.host}:{args.port}: {exc}", file=sys.stderr)
        return 1
    server.daemon_threads = True
    if args.simulator:
        mode = "SYMULATOR"
    elif args.simulate_setup:
        mode = f"SYMULOWANY MODUŁ WIFI ({args.simulate_setup}): kreator w Ustawieniach, dane w {data_file.name}"
    elif gateway.paired:
        mode = f"ekspres {gateway.host}"
    else:
        mode = "NIESPAROWANY: otwórz panel i kliknij „Sparuj ekspres”"
    _print_urls(args.host, args.port, mode)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
