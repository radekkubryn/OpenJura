"""What the panel learns from the machine over time.

* :class:`AlertLog` - when a machine message (no beans, empty tray, …) came and went.
* :class:`WearLog` - one maintenance-percent snapshot per day, and a forecast
  ("descaling in about 12 days") from how fast the percentages rise.
* :class:`BeanStore` - an *estimate* of the beans left in the hopper: the
  machine does not report grams, so every coffee counted by the machine's own
  product counters takes a typical dose off the last refill.

All three only use reads the panel already makes; none opens a connection.
"""

from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path
from typing import Any

# Messages that come and go during normal use and are not worth a log line.
TRANSIENT_ALERTS = frozenset({
    "welcome", "heating_up", "coffee_ready", "please_wait", "coffee_rinsing", "system_filling",
    "goodbye", "enjoy_product", "energy_safe", "active_rf_filter", "remote_screen", "locked_keys",
    "program_mode_status", "powder_product", "system_emptying",
})
ALERT_LOG_READ = 300

MAINTENANCE_KINDS = ("cleaning", "filter_change", "descale")
FORECAST_WINDOW_DAYS = 14
FORECAST_MIN_DAYS = 3

# Typical ground coffee per drink, in grams. JURA does not publish doses per
# product and the machine does not report them: these are rough values for
# whole-bean machines, corrected by the user's factor.
GRAMS_DEFAULT = 9.0
GRAMS = {
    "ristretto": 8.0, "espresso": 8.0, "espresso_macchiato": 8.0, "cortado": 8.0,
    "coffee": 10.0, "lungo": 10.0, "americano": 10.0, "caffe_barista": 11.0, "lungo_barista": 11.0,
    "cappuccino": 9.0, "latte_macchiato": 9.0, "flat_white": 9.0, "caffe_latte": 9.0,
    "espresso_doppio": 16.0,
}
NO_BEANS_WORDS = ("milk", "water", "foam", "powder", "tea")
BEAN_FACTOR_RANGE = (0.6, 1.5)
BEAN_USE_WINDOW_DAYS = 14


def grams_for(product: str) -> float:
    """Ground coffee for one drink of ``product`` (before the user's factor)."""
    name = product.lower()
    if name in GRAMS:
        return GRAMS[name]
    if any(w in name for w in NO_BEANS_WORDS) and "coffee" not in name and "espresso" not in name:
        return 0.0
    if name.startswith("2_") or "double" in name or "doppio" in name or name.startswith("two_"):
        return 2 * GRAMS_DEFAULT
    return GRAMS_DEFAULT


def _day(ts: float) -> str:
    return time.strftime("%Y-%m-%d", time.localtime(ts))


def _read_lines(path: Path, limit: int | None = None) -> list[dict[str, Any]]:
    try:
        lines = path.read_text("utf-8").splitlines()
    except FileNotFoundError:
        return []
    out = []
    for line in lines[-limit:] if limit else lines:
        try:
            item = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(item, dict):
            out.append(item)
    return out


def _append_line(path: Path, entry: dict[str, Any]) -> None:
    with path.open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(entry, ensure_ascii=False) + "\n")


# ---------------------------------------------------------------------------
class AlertLog:
    """``{"ts", "alert", "on"}`` per change; the current set is replayed from the file at start."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self._lock = threading.Lock()
        path.parent.mkdir(parents=True, exist_ok=True)
        self._current: set[str] = set()
        for e in _read_lines(path):
            (self._current.add if e.get("on") else self._current.discard)(str(e.get("alert")))

    def update(self, alerts: list[str], now: float | None = None) -> list[dict[str, Any]]:
        """Log what appeared and what went away since the last status; returns the new events."""
        now = time.time() if now is None else now
        seen = {a for a in alerts if a not in TRANSIENT_ALERTS}
        with self._lock:
            events = [{"ts": now, "alert": a, "on": True} for a in sorted(seen - self._current)]
            events += [{"ts": now, "alert": a, "on": False} for a in sorted(self._current - seen)]
            for e in events:
                _append_line(self.path, e)
            self._current = seen
        return events

    def list(self, limit: int = ALERT_LOG_READ) -> list[dict[str, Any]]:
        """Newest last."""
        with self._lock:
            return _read_lines(self.path, limit)


# ---------------------------------------------------------------------------
class WearLog:
    """Maintenance percentages: a line when a value changes (a few per day at most)."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self._lock = threading.Lock()
        path.parent.mkdir(parents=True, exist_ok=True)
        last = _read_lines(path, 1)
        self._last = last[0].get("percent") if last else None

    def record(self, percent: dict[str, Any], now: float | None = None) -> bool:
        now = time.time() if now is None else now
        values = {k: percent.get(k) for k in MAINTENANCE_KINDS}
        values = {k: v for k, v in values.items() if isinstance(v, (int, float)) and 0 <= v <= 100}
        if not values:
            return False
        with self._lock:
            if values == self._last:
                return False
            _append_line(self.path, {"ts": now, "day": _day(now), "percent": values})
            self._last = values
        return True

    def forecast(self, now: float | None = None) -> dict[str, Any]:
        """Days until each maintenance is due, from the rise over the last 14 days.

        A drop in the percentage means the maintenance was done: only points
        after the last drop count. ``None`` when there are fewer than 3 days of
        data or the value did not rise.
        """
        now = time.time() if now is None else now
        with self._lock:
            points = _read_lines(self.path)
        since = now - FORECAST_WINDOW_DAYS * 86400
        out: dict[str, Any] = {}
        for kind in MAINTENANCE_KINDS:
            series = [(p["ts"], p["percent"][kind]) for p in points
                      if isinstance(p.get("ts"), (int, float)) and isinstance(p.get("percent"), dict)
                      and isinstance(p["percent"].get(kind), (int, float))]
            # keep the run after the last reset
            start = 0
            for i in range(1, len(series)):
                if series[i][1] < series[i - 1][1]:
                    start = i
            series = [s for s in series[start:] if s[0] >= since]
            entry: dict[str, Any] = {"percent": series[-1][1] if series else None, "days": None, "since_days": None}
            if len(series) >= 2:
                span = (series[-1][0] - series[0][0]) / 86400
                rise = series[-1][1] - series[0][1]
                entry["since_days"] = round(span, 1)
                if span >= FORECAST_MIN_DAYS - 1 and rise > 0:
                    rate = rise / span
                    entry["days"] = max(0, round((100 - series[-1][1]) / rate))
                    entry["per_day"] = round(rate, 2)
            out[kind] = entry
        return out


# ---------------------------------------------------------------------------
class BeanStore:
    """Estimated beans left: ``grams`` after the last refill minus what the machine counted since."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self._lock = threading.Lock()
        path.parent.mkdir(parents=True, exist_ok=True)

    def _read(self) -> dict[str, Any]:
        try:
            data = json.loads(self.path.read_text("utf-8"))
        except (FileNotFoundError, json.JSONDecodeError):
            data = {}
        data.setdefault("grams", None)        # None: never refilled through the panel
        data.setdefault("filled_at", None)
        data.setdefault("filled_grams", None)
        data.setdefault("factor", 1.0)
        data.setdefault("counts", None)       # last product counters seen
        data.setdefault("use", [])            # [[day, grams]] for the daily average
        return data

    def _write(self, data: dict[str, Any]) -> None:
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), "utf-8")
        os.replace(tmp, self.path)

    def refill(self, grams: float, now: float | None = None) -> dict[str, Any]:
        now = time.time() if now is None else now
        with self._lock:
            data = self._read()
            data.update(grams=float(grams), filled_at=now, filled_grams=float(grams), empty_reported=None)
            self._write(data)
            return self.summary(data, now)

    def set_factor(self, factor: float) -> dict[str, Any]:
        lo, hi = BEAN_FACTOR_RANGE
        with self._lock:
            data = self._read()
            data["factor"] = round(min(hi, max(lo, float(factor))), 2)
            self._write(data)
            return self.summary(data)

    def on_counters(self, by_name: dict[str, Any], now: float | None = None) -> float:
        """Take the coffees counted since the last read off the estimate; returns the grams used."""
        now = time.time() if now is None else now
        counts = {str(k): int(v) for k, v in by_name.items() if isinstance(v, int) and not isinstance(v, bool)}
        with self._lock:
            data = self._read()
            old = data["counts"]
            data["counts"] = counts
            used = 0.0
            # First read, or counters went backwards (another machine, reset): new baseline only.
            if old is not None and all(counts.get(k, 0) >= v for k, v in old.items()):
                for name, n in counts.items():
                    delta = n - old.get(name, 0)
                    if delta > 0:
                        used += delta * grams_for(name) * data["factor"]
            if used:
                day = _day(now)
                use = [u for u in data["use"] if u[0] >= _day(now - 40 * 86400)]
                if use and use[-1][0] == day:
                    use[-1][1] = round(use[-1][1] + used, 1)
                else:
                    use.append([day, round(used, 1)])
                data["use"] = use
                if data["grams"] is not None:
                    data["grams"] = round(max(0.0, data["grams"] - used), 1)
            self._write(data)
            return used

    def machine_empty(self, now: float | None = None) -> None:
        """The machine itself reported "no beans": the estimate is 0 whatever it said."""
        with self._lock:
            data = self._read()
            if data["grams"] is not None:
                data["grams"] = 0.0
                data["empty_reported"] = time.time() if now is None else now
                self._write(data)

    def summary(self, data: dict[str, Any] | None = None, now: float | None = None) -> dict[str, Any]:
        now = time.time() if now is None else now
        if data is None:
            with self._lock:
                data = self._read()
        since = _day(now - BEAN_USE_WINDOW_DAYS * 86400)
        recent = [u for u in data["use"] if u[0] > since]
        days_left = per_day = None
        if recent:
            first = time.mktime(time.strptime(recent[0][0], "%Y-%m-%d"))
            span = max(1.0, min(BEAN_USE_WINDOW_DAYS, (now - first) / 86400))
            per_day = sum(u[1] for u in recent) / span
            if data["grams"] is not None and per_day > 0 and span >= 2:
                days_left = round(data["grams"] / per_day, 1)
        return {
            "grams": data["grams"],
            "filled_at": data["filled_at"],
            "filled_grams": data["filled_grams"],
            "factor": data["factor"],
            "per_day": round(per_day, 1) if per_day is not None else None,
            "days_left": days_left,
            "empty_reported": data.get("empty_reported"),
            "tracking": data["counts"] is not None,
        }
