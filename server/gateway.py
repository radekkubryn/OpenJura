"""Single-connection gateway to the Jura WiFi dongle.

The Smart Connect dongle accepts exactly one TCP session at a time and
resets back-to-back reconnects, so every machine call in the app goes
through one :class:`Gateway` that owns one :class:`JuraClient`, keeps it
open while the app is busy and hangs up after a short idle period (so the
J.O.E. phone app can still get in).
"""

from __future__ import annotations

import itertools
import re
import socket
import threading
import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Callable

from jura_connect import discovery
from jura_connect.profile import lookup_by_article_number

from jura_connect import (
    CommandError,
    CredentialStore,
    DestructiveCommandError,
    HandshakeError,
    JuraClient,
    PairingTimeout,
    get_command,
    list_commands,
    load_profile,
    run_named,
)

from . import messages
from .messages import coded

# Secrets that must never leave the server.
_SECRET_KEYS = {"auth_hash", "pin", "new_hash"}
_SECRET_LINE = re.compile(r"(?im)^.*(auth[-_ ]?hash|@hp4:[0-9a-f]{8,}).*\n?")

# Commands the UI must not drive through the generic console: brewing has
# its own job flow (progress + cancel), language-download reads a file
# from the server's disk.
JOB_ONLY_COMMANDS = {"brew"}
UNSUPPORTED_COMMANDS = {
    "language-download": "wymaga pliku S-record na dysku serwera; celowo pominięte",
}

# From the jura-connect README: implemented from the APK, exercised only
# against the simulator, never confirmed on real hardware.
EXPERIMENTAL_PREFIXES = (
    "process-",
    "pmode",
    "coffee-timer",
    "language",
    "milk-cooler",
    "barista-counters",
    "daily-",
    "reset-daily",
)

IDLE_CLOSE_SECONDS = 20.0
RECONNECT_GAP_SECONDS = 1.5
BUSY_WAIT_SECONDS = 8.0
PAIR_TIMEOUT_SECONDS = 120.0
DEFAULT_PORT = 51515

# Handshake states from jura_connect's _classify() -> message codes for the UI.
_PAIR_REFUSALS = {
    "WRONG_PIN": "pair_wrong_pin",
    "WRONG_HASH": "pair_wrong_hash",
    "ABORTED": "pair_aborted",
}


class BusyError(RuntimeError):
    """The dongle is held by a running job (brew / long watch)."""


class NotPairedError(RuntimeError):
    """This installation has no pairing yet; the UI must offer to pair."""


class _Captured(Exception):
    def __init__(self, frame: str) -> None:
        super().__init__(frame)
        self.frame = frame


class _DryRunClient(JuraClient):
    """A client that stops at the first frame it would put on the wire."""

    def request(self, cmd: str, **_kwargs: Any) -> str:  # type: ignore[override]
        raise _Captured(cmd)


def sanitize(value: Any) -> Any:
    """Drop pairing secrets from any nested result before it is served."""
    if isinstance(value, str):
        return _SECRET_LINE.sub("", value)
    if isinstance(value, dict):
        return {k: sanitize(v) for k, v in value.items() if k not in _SECRET_KEYS}
    if isinstance(value, (list, tuple)):
        return [sanitize(v) for v in value]
    return value


def is_experimental(name: str) -> bool:
    return name.startswith(EXPERIMENTAL_PREFIXES)


@dataclass
class Job:
    id: str
    kind: str
    title: str
    product: str | None = None
    state: str = "queued"  # queued | running | done | cancelled | error
    frames: list[dict[str, Any]] = field(default_factory=list)
    message: str = ""
    # Message code and parameters for the panel's translations (server/messages.py);
    # None for raw texts (library errors), which the panel shows as they are.
    code: str | None = None
    params: dict[str, str] = field(default_factory=dict)
    started_at: float = field(default_factory=time.time)
    finished_at: float | None = None
    cancel_requested: bool = False
    meta: dict[str, Any] = field(default_factory=dict)

    def say(self, code: str, **params: Any) -> None:
        """Set a coded message (translated by the panel)."""
        self.params = {k: str(v) for k, v in params.items()}
        self.code, self.message = code, messages.text(code, **self.params)

    def say_raw(self, message: str) -> None:
        """Set an untranslated message, e.g. a library error."""
        self.code, self.params, self.message = None, {}, message

    def say_exc(self, exc: BaseException) -> None:
        """The exception's own message code when it has one, else ``Type: text``."""
        own = messages.fields(exc)
        if own:
            self.say(own["code"], **own["params"])
        else:
            self.say_raw(f"{type(exc).__name__}: {exc}")

    def to_dict(self) -> dict[str, Any]:
        last = self.frames[-1] if self.frames else None
        return {
            "id": self.id,
            "kind": self.kind,
            "title": self.title,
            "product": self.product,
            "state": self.state,
            "message": self.message,
            "code": self.code,
            "params": self.params,
            "frames": self.frames[-40:],
            "last": last,
            "started_at": self.started_at,
            # Seconds since start by the server's clock: a phone's clock may differ.
            "elapsed": round(time.time() - self.started_at, 1),
            "finished_at": self.finished_at,
            "cancel_requested": self.cancel_requested,
        }


def _progress_dict(p: Any) -> dict[str, Any]:
    return {
        "state": p.state_name,
        "subject": p.subject,
        "type": getattr(p.progress_type, "name", str(p.progress_type)),
        "percent": p.percent,
        "actual": p.actual,
        "maximum": p.maximum,
        "fraction": p.fraction,
        "complete": p.is_complete,
        "raw": p.raw,
        "t": time.time(),
    }


class Gateway:
    def __init__(
        self,
        *,
        host: str,
        port: int,
        conn_id: str,
        auth_hash: str,
        pin: str,
        machine_type: str,
        label: str,
        mode: str,
    ) -> None:
        self.host = host
        self.port = port
        self.conn_id = conn_id
        self._auth_hash = auth_hash
        self._pin = pin
        self.machine_type = machine_type
        self.label = label
        self.mode = mode
        self.profile = load_profile(machine_type)
        self._lock = threading.Lock()
        self._client: JuraClient | None = None
        self._last_used = 0.0
        self._last_closed = 0.0
        self._jobs: dict[str, Job] = {}
        self._active_job: Job | None = None
        self._job_seq = itertools.count(1)
        self._on_job_done: list[Callable[[Job], None]] = []
        self._pair_client: JuraClient | None = None
        # Built-in simulator only: lets the panel act as if no machine were paired (for testing).
        self.sim_paired = True
        threading.Thread(target=self._idle_closer, daemon=True).start()

    # -- construction ----------------------------------------------------
    @classmethod
    def from_store(
        cls, name: str, store: CredentialStore, machine_type: str = "EF1120"
    ) -> "Gateway":
        """Gateway for the stored pairing, or an unpaired one on a fresh device."""
        creds = store.get(name)
        if creds is None:
            return cls(
                host="",
                port=DEFAULT_PORT,
                conn_id="",
                auth_hash="",
                pin="",
                machine_type=machine_type,
                label=name,
                mode="unpaired",
            )
        host, _, port = creds.address.partition(":")
        return cls(
            host=host,
            port=int(port or DEFAULT_PORT),
            conn_id=creds.conn_id,
            auth_hash=creds.auth_hash,
            pin=creds.pin or "",
            machine_type=creds.machine_type or machine_type,
            label=name,
            mode="machine",
        )

    @property
    def connected(self) -> bool:
        return self._client is not None

    @property
    def paired(self) -> bool:
        if self.mode == "simulator":
            return self.sim_paired
        return self.mode != "unpaired"

    def set_sim_paired(self, value: bool) -> None:
        """Pretend the built-in simulator is (not) paired. Refused for a real machine."""
        if self.mode != "simulator":
            raise KeyError("simulator")
        job = self._active_job
        if job is not None:
            raise coded(BusyError, "busy_job", title=job.title)
        if not value:
            self._drop_client()
        self.sim_paired = bool(value)

    def _require_paired(self) -> None:
        if not self.paired:
            raise coded(NotPairedError, "not_paired")

    def on_job_done(self, callback: Callable[[Job], None]) -> None:
        self._on_job_done.append(callback)

    # -- connection management -------------------------------------------
    def _new_client(self) -> JuraClient:
        return JuraClient(
            self.host,
            port=self.port,
            conn_id=self.conn_id,
            auth_hash=self._auth_hash,
            profile=self.profile,
            pin=self._pin,
        )

    def _drop_client(self) -> None:
        client, self._client = self._client, None
        if client is not None:
            try:
                client.close()
            except OSError:
                pass
            self._last_closed = time.monotonic()

    def _ensure_client(self) -> JuraClient:
        if self._client is not None:
            return self._client
        last_error: Exception | None = None
        for attempt in range(4):
            gap = RECONNECT_GAP_SECONDS * (attempt + 1) - (
                time.monotonic() - self._last_closed
            )
            if gap > 0:
                time.sleep(gap)
            client = self._new_client()
            try:
                result = client.connect(timeout=10)
            except (HandshakeError, OSError, TimeoutError) as exc:
                last_error = exc
                try:
                    client.close()
                except OSError:
                    pass
                self._last_closed = time.monotonic()
                continue
            if result.state != "CORRECT":
                client.close()
                raise coded(CommandError, "conn_refused", state=result.state)
            self._client = client
            return client
        raise coded(ConnectionError, "connect_failed", detail=last_error)

    def _idle_closer(self) -> None:
        while True:
            time.sleep(2.0)
            if self._client is None:
                continue
            if time.monotonic() - self._last_used < IDLE_CLOSE_SECONDS:
                continue
            if self._lock.acquire(blocking=False):
                try:
                    if (
                        self._client is not None
                        and time.monotonic() - self._last_used >= IDLE_CLOSE_SECONDS
                    ):
                        self._drop_client()
                finally:
                    self._lock.release()

    def _acquire(self) -> None:
        if not self._lock.acquire(timeout=BUSY_WAIT_SECONDS):
            job = self._active_job
            if job and job.kind == "pair":
                raise coded(BusyError, "busy_pairing")
            if job:
                raise coded(BusyError, "busy_job", title=job.title)
            raise coded(BusyError, "busy")

    # -- commands ----------------------------------------------------------
    def run(
        self,
        name: str,
        args: list[str] | tuple[str, ...] = (),
        *,
        allow_destructive: bool = False,
        timeout: float = 8.0,
    ) -> dict[str, Any]:
        if name in UNSUPPORTED_COMMANDS:
            raise coded(CommandError, "unsupported", name=name, reason=UNSUPPORTED_COMMANDS[name])
        spec = get_command(name)
        self._require_paired()
        self._acquire()
        try:
            for attempt in range(2):
                client = self._ensure_client()
                try:
                    result = run_named(
                        client,
                        spec.name,
                        list(args),
                        timeout=timeout,
                        allow_destructive=allow_destructive,
                    )
                except (ConnectionError, BrokenPipeError, OSError) as exc:
                    if isinstance(exc, TimeoutError) or attempt == 1:
                        self._drop_client()
                        raise
                    self._drop_client()
                    continue
                self._last_used = time.monotonic()
                payload = result.to_dict()
                payload["text"] = result.format()
                return sanitize(payload)
            raise ConnectionError("unreachable")
        finally:
            self._last_used = time.monotonic()
            self._lock.release()

    def offline(self, name: str, args: list[str] | tuple[str, ...] = ()) -> dict[str, Any]:
        """Run a profile-only command (no machine I/O, no connection)."""
        result = run_named(self._new_client(), name, list(args))
        payload = result.to_dict()
        payload["text"] = result.format()
        return sanitize(payload)

    # -- catalogue -----------------------------------------------------------
    def catalogue(self) -> dict[str, Any]:
        commands = []
        for spec in list_commands():
            commands.append(
                {
                    "name": spec.name,
                    "description": spec.description,
                    "usage": spec.usage(),
                    "destructive": spec.destructive,
                    "dynamic": spec.dynamic_danger is not None,
                    "danger": spec.danger,
                    "experimental": is_experimental(spec.name),
                    "job_only": spec.name in JOB_ONLY_COMMANDS,
                    "unsupported": UNSUPPORTED_COMMANDS.get(spec.name),
                    "arguments": [
                        {
                            "name": a.name,
                            "help": a.help,
                            "optional": a.optional,
                            "variadic": a.variadic,
                        }
                        for a in spec.arguments
                    ],
                }
            )
        settings = []
        for s in self.profile.settings:
            settings.append(
                {
                    "name": s.name,
                    "raw_name": s.raw_name,
                    "kind": s.kind,
                    "items": [{"name": i.name, "raw_name": i.raw_name} for i in s.items],
                    "minimum": s.minimum,
                    "maximum": s.maximum,
                    "step": s.step,
                }
            )
        products = self.offline("products")["value"]
        # The panel greys out "schedule" for drinks the machine XML marks Coffeetimer="false".
        client = self._new_client()
        for item in products.get("products", []):
            try:
                item["coffee_timer"] = bool(client.resolve_product(item["name"]).coffee_timer)
            except Exception:  # noqa: BLE001 - a missing flag must not break the catalogue
                item["coffee_timer"] = False
        return {
            "commands": commands,
            "products": products,
            "processes": [p.name for p in self.profile.processes],
            "settings": settings,
        }

    # -- jobs ------------------------------------------------------------------
    def job(self, job_id: str) -> Job | None:
        return self._jobs.get(job_id)

    def active_job(self) -> Job | None:
        return self._active_job

    def register_job(self, job: Job) -> None:
        """Track a job that does not hold the dongle (e.g. WiFi setup over Bluetooth)."""
        self._jobs[job.id] = job

    def validate_brew(self, args: list[str]) -> str:
        """Build the recipe exactly as ``brew`` would, without sending it.

        Returns the ``@TP:`` frame; raises :class:`CommandError` for an
        unknown product, out-of-range value or illegal preselection.
        """
        dry = _DryRunClient(self.host, port=self.port, profile=self.profile)
        try:
            run_named(dry, "brew", args, allow_destructive=True)
        except _Captured as captured:
            return captured.frame
        raise CommandError("brew: nie zbudowano przepisu")

    def start_brew(self, product: str, brew_args: list[str], meta: dict[str, Any]) -> Job:
        self._require_paired()
        # Validate locally first so a bad recipe never reaches the wire.
        definition = self._new_client().resolve_product(product)
        meta["recipe"] = self.validate_brew([definition.name, *brew_args])
        job = Job(
            id=uuid.uuid4().hex[:12],
            kind="brew",
            title=meta.get("title") or definition.name,
            product=definition.name,
            meta=meta,
        )
        self._acquire()  # released by the worker thread
        self._jobs[job.id] = job
        self._active_job = job
        threading.Thread(
            target=self._brew_worker, args=(job, [definition.name, *brew_args]), daemon=True
        ).start()
        return job

    def cancel_job(self, job_id: str) -> Job | None:
        job = self._jobs.get(job_id)
        if job is not None and job.state in ("queued", "running"):
            job.cancel_requested = True
            if job.kind == "pair":
                self._abort_pair_wait()
        return job

    # -- pairing -------------------------------------------------------------
    def start_pairing(
        self,
        host: str,
        port: int,
        pin: str,
        persist: Callable[[dict[str, Any]], None],
    ) -> Job:
        """Pair this installation with the machine in a background job.

        The machine shows a "Connect" prompt and the user has up to
        ``PAIR_TIMEOUT_SECONDS`` to press OK. On success ``persist`` gets the
        new credentials (it saves them to the store) and the gateway switches
        to them in place, so the running app needs no restart.
        """
        # The built-in simulator keeps its own pairing. The setup wizard (simulation only) may
        # run a trial pairing against the simulated module's machine on this computer: a real
        # handshake, nothing saved, the gateway stays on the built-in simulator. A machine
        # elsewhere on the network is never contacted from the simulator.
        trial = self.mode == "simulator"
        if trial and not host.startswith("127."):
            raise coded(CommandError, "sim_no_pair")
        self._acquire()  # released by the worker thread
        job = Job(id=uuid.uuid4().hex[:12], kind="pair", title="Parowanie", meta={"address": f"{host}:{port}"})
        job.state = "running"
        job.say("pair_connecting")
        self._jobs[job.id] = job
        self._active_job = job
        threading.Thread(
            target=self._pair_worker, args=(job, host, port, pin, persist, trial), daemon=True
        ).start()
        return job

    def _abort_pair_wait(self) -> None:
        client = getattr(self, "_pair_client", None)
        sock = getattr(getattr(client, "conn", None), "_sock", None)
        if sock is not None:
            try:
                sock.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass

    @staticmethod
    def detect_machine_type(host: str) -> tuple[str, str] | None:
        """(EF profile code, model name) from the dongle's article number, if the library knows it.

        Every JURA machine with a WiFi Connect module answers the same UDP probe
        the J.O.E. app sends; its article number maps to a machine profile in the
        catalogue that ships with jura-connect (the J.O.E. app's own list).
        """
        try:
            machine = discovery.probe(host, timeout=3)
        except OSError:
            return None
        if machine is None or not machine.article_number:
            return None
        entry = lookup_by_article_number(machine.article_number)
        if entry is None:
            return None
        try:
            load_profile(entry.ef_code)
        except Exception:  # catalogue lists it, but no XML profile ships for it
            return None
        return entry.ef_code, entry.friendly_name

    def _pair_worker(
        self,
        job: Job,
        host: str,
        port: int,
        pin: str,
        persist: Callable[[dict[str, Any]], None],
        trial: bool = False,
    ) -> None:
        conn_id = JuraClient.random_conn_id()
        detected = None if trial else self.detect_machine_type(host)
        machine_type = detected[0] if detected else self.machine_type
        profile = load_profile(machine_type) if detected else self.profile
        if detected:
            job.meta["model"] = detected[1]
            job.say("pair_detected", model=detected[1], ef=detected[0])
        client = JuraClient(host, port=port, conn_id=conn_id, pin=pin, profile=profile)
        self._pair_client = client
        try:
            # The dongle takes one session at a time: hang up our own first.
            self._drop_client()
            if job.cancel_requested:
                job.state = "cancelled"
                job.say("pair_cancelled")
                return

            def prompt(_msg: str) -> None:
                job.say("pair_press_ok")
                job.frames.append({"state": "WAIT_OK", "t": time.time()})

            try:
                result = client.pair(timeout=PAIR_TIMEOUT_SECONDS, on_user_prompt=prompt)
            except PairingTimeout:
                job.state = "error"
                job.say("pair_timeout", seconds=f"{PAIR_TIMEOUT_SECONDS:.0f}")
                return
            except (HandshakeError, OSError) as exc:
                if job.cancel_requested:
                    job.state = "cancelled"
                    job.say("pair_cancelled")
                else:
                    job.state = "error"
                    job.say("pair_connect_failed", address=f"{host}:{port}", detail=exc)
                return
            if result.state != "CORRECT":
                job.state = "error"
                if result.state in _PAIR_REFUSALS:
                    job.say(_PAIR_REFUSALS[result.state])
                else:
                    job.say("pair_refused", state=result.state)
                return
            if not result.new_hash:
                job.state = "error"
                job.say("pair_no_key")
                return
            if trial:
                self.sim_paired = True  # the simulator's "pair again" test ends paired
                job.state = "done"
                job.say("pair_trial_done")
                return
            creds = {
                "host": host,
                "port": port,
                "conn_id": conn_id,
                "auth_hash": result.new_hash,
                "pin": pin,
                "machine_type": machine_type,
            }
            saved = True
            try:
                persist(creds)
            except Exception as exc:  # still usable until restart
                saved = False
                job.say("pair_not_saved", detail=exc)
            self.host, self.port, self.conn_id = host, port, conn_id
            self._auth_hash, self._pin = result.new_hash, pin
            self.machine_type, self.profile = machine_type, profile
            self.mode = "machine"
            job.state = "done"
            if saved:
                job.say("pair_done")
        except Exception as exc:  # surfaced to the UI, never swallowed
            job.state = "error"
            job.say_exc(exc)
        finally:
            self._pair_client = None
            try:
                client.close()
            except Exception:
                pass
            self._last_closed = time.monotonic()
            job.finished_at = time.time()
            self._active_job = None
            self._lock.release()
            for callback in self._on_job_done:
                try:
                    callback(job)
                except Exception:
                    pass

    def _brew_worker(self, job: Job, args: list[str]) -> None:
        try:
            client = self._ensure_client()
            job.state = "running"
            job.say("brew_sending")
            reply = str(run_named(client, "brew", args, timeout=10, allow_destructive=True).value)
            # "@tp" accepts; "@tp:00" is the machine's ACK-and-ignore rejection
            # and "@an:error" a refusal — neither is followed by progress frames.
            ack = reply.strip().lower()
            if not ack.startswith("@tp") or ack.startswith("@tp:00"):
                job.state = "error"
                job.say("brew_rejected", reply=reply)
                return
            job.say("brew_accepted", reply=reply)
            deadline = time.monotonic() + 240
            finished = False
            while not finished and time.monotonic() < deadline:
                if job.cancel_requested:
                    # Stay non-terminal until the machine answers, so pollers
                    # see the final message together with the final state.
                    job.say("brew_cancelling")
                    try:
                        run_named(client, "cancel", [], timeout=12)
                        outcome = "brew_cancelled"
                    except TimeoutError:
                        outcome = "brew_cancel_unconfirmed"
                        self._drop_client()
                    job.say(outcome)
                    job.state = "cancelled"
                    break
                for p in client.iter_progress(timeout=1.0):
                    job.frames.append(_progress_dict(p))
                    if p.is_complete:
                        finished = True
                        break
                    if job.cancel_requested:
                        break
            if job.state == "running":
                if finished:
                    job.state = "done"
                    job.say("brew_done")
                else:
                    job.state = "done"
                    job.say("brew_no_enjoy")
        except (DestructiveCommandError, CommandError) as exc:
            job.state = "error"
            if messages.fields(exc):
                job.say_exc(exc)
            else:
                job.say_raw(str(exc))
        except Exception as exc:  # surfaced to the UI, never swallowed
            job.state = "error"
            job.say_exc(exc)
            self._drop_client()
        finally:
            job.finished_at = time.time()
            self._last_used = time.monotonic()
            self._active_job = None
            self._lock.release()
            for callback in self._on_job_done:
                try:
                    callback(job)
                except Exception:
                    pass

    def status(self) -> dict[str, Any]:
        job = self._active_job
        return {
            "connected": self._client is not None,
            "busy": job is not None,
            "job": job.to_dict() if job else None,
        }
