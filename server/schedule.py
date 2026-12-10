"""Coffees scheduled for later: kept on disk, brewed by the panel server itself.

The machine's own coffee timer (``coffee-timer``) only reaches 16 hours ahead,
cannot be cancelled and was never tested on hardware. Instead the server keeps
the plan and, at the chosen moment, starts the ordinary brew job the panel uses
for "Parz". The computer running the panel has to be on at that time.
"""

from __future__ import annotations

import json
import threading
import uuid
from pathlib import Path
from typing import Any

# A plan whose time passed while the server was off (or the machine stayed
# busy) is dropped after this long instead of brewing a surprise coffee.
LATE_LIMIT_SECONDS = 10 * 60
# Furthest ahead a plan may be set.
MAX_AHEAD_SECONDS = 30 * 86400
MIN_AHEAD_SECONDS = 60
TICK_SECONDS = 15


class ScheduleStore:
    def __init__(self, path: Path) -> None:
        self.path = path
        self._lock = threading.Lock()
        self.path.parent.mkdir(parents=True, exist_ok=True)

    def _read(self) -> list[dict[str, Any]]:
        try:
            data = json.loads(self.path.read_text("utf-8"))
        except (FileNotFoundError, json.JSONDecodeError):
            return []
        return [p for p in data if isinstance(p, dict) and "id" in p and "at" in p] if isinstance(data, list) else []

    def _write(self, plans: list[dict[str, Any]]) -> None:
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(plans, ensure_ascii=False, indent=1), "utf-8")
        tmp.replace(self.path)

    def list(self) -> list[dict[str, Any]]:
        """Soonest first."""
        with self._lock:
            return sorted(self._read(), key=lambda p: p["at"])

    def add(self, plan: dict[str, Any]) -> dict[str, Any]:
        plan = {**plan, "id": uuid.uuid4().hex[:12]}
        with self._lock:
            plans = self._read()
            plans.append(plan)
            self._write(plans)
        return plan

    def remove(self, plan_id: str) -> dict[str, Any] | None:
        with self._lock:
            plans = self._read()
            gone = next((p for p in plans if p["id"] == plan_id), None)
            if gone is not None:
                self._write([p for p in plans if p["id"] != plan_id])
            return gone
