"""Daily backups of the household's data: ``data/backups/YYYY-MM-DD.zip``, the last 14 kept.

Each zip holds the panel's own data files as they are on disk (profiles,
brew history, scheduled coffees, beans, machine messages, wear). Restoring
puts back the profiles through the ordinary import (mode ``replace``); the
other files are history and are kept for reference only.
"""

from __future__ import annotations

import io
import json
import re
import threading
import time
import zipfile
from pathlib import Path
from typing import Any

KEEP = 14
CHECK_SECONDS = 3600
NAME_RE = re.compile(r"\d{4}-\d{2}-\d{2}\.zip")
PROFILES_ENTRY = "profiles.json"


class BackupManager:
    def __init__(self, folder: Path, files: dict[str, Path | None], profiles_entry: str = PROFILES_ENTRY) -> None:
        """``files`` maps the name inside the zip to the file on disk (missing files are skipped)."""
        self.folder = folder
        self.files = {k: v for k, v in files.items() if v is not None}
        self.profiles_entry = profiles_entry
        self._lock = threading.Lock()

    def _path(self, name: str) -> Path:
        if not NAME_RE.fullmatch(name):
            raise FileNotFoundError(name)
        return self.folder / name

    def list(self) -> list[dict[str, Any]]:
        """Newest first."""
        if not self.folder.is_dir():
            return []
        out = []
        for p in sorted(self.folder.glob("*.zip"), reverse=True):
            if NAME_RE.fullmatch(p.name):
                st = p.stat()
                out.append({"name": p.name, "size": st.st_size, "created": st.st_mtime})
        return out

    def create(self, now: float | None = None) -> dict[str, Any]:
        """Write today's backup (replacing one made earlier today) and drop the oldest beyond KEEP."""
        now = time.time() if now is None else now
        name = time.strftime("%Y-%m-%d", time.localtime(now)) + ".zip"
        with self._lock:
            self.folder.mkdir(parents=True, exist_ok=True)
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
                for entry, path in self.files.items():
                    if path.is_file():
                        zf.write(path, entry)
                zf.writestr("backup.json", json.dumps({"format": "jura-backup", "version": 1, "created": now}))
            tmp = self.folder / (name + ".tmp")
            tmp.write_bytes(buf.getvalue())
            tmp.replace(self.folder / name)
            for old in self.list()[KEEP:]:
                (self.folder / old["name"]).unlink(missing_ok=True)
        return next(b for b in self.list() if b["name"] == name)

    def run_if_due(self, now: float | None = None) -> bool:
        now = time.time() if now is None else now
        today = time.strftime("%Y-%m-%d", time.localtime(now)) + ".zip"
        if any(b["name"] == today for b in self.list()):
            return False
        self.create(now)
        return True

    def read(self, name: str) -> bytes:
        return self._path(name).read_bytes()

    def profiles(self, name: str) -> dict[str, Any]:
        """The profiles file inside a backup, as the import endpoint expects it."""
        with zipfile.ZipFile(self._path(name)) as zf:
            return json.loads(zf.read(self.profiles_entry).decode("utf-8"))

    def start(self, on_error) -> None:
        def loop() -> None:
            while True:
                try:
                    self.run_if_due()
                except Exception as exc:  # noqa: BLE001 - keep trying next hour
                    on_error(exc)
                time.sleep(CHECK_SECONDS)

        threading.Thread(target=loop, name="backup", daemon=True).start()
