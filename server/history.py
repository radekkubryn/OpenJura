"""Brew history: one JSON line per finished brew started from the panel."""

from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Any

# The panel only ever shows recent history; older lines stay on disk.
READ_LIMIT = 5000


class HistoryStore:
    def __init__(self, path: Path) -> None:
        self.path = path
        self._lock = threading.Lock()
        self.path.parent.mkdir(parents=True, exist_ok=True)

    def append(self, entry: dict[str, Any]) -> None:
        line = json.dumps(entry, ensure_ascii=False)
        with self._lock, self.path.open("a", encoding="utf-8") as fh:
            fh.write(line + "\n")

    def list(self, limit: int = READ_LIMIT) -> list[dict[str, Any]]:
        """Newest last; malformed lines (e.g. a crash mid-write) are skipped."""
        with self._lock:
            try:
                lines = self.path.read_text("utf-8").splitlines()
            except FileNotFoundError:
                return []
        entries = []
        for line in lines[-limit:]:
            try:
                item = json.loads(line)
            except json.JSONDecodeError:
                continue
            if isinstance(item, dict):
                entries.append(item)
        return entries
