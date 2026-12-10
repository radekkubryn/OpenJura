"""User profiles and their saved drinks, persisted to a JSON file."""

from __future__ import annotations

import json
import os
import re
import threading
import time
import uuid
from pathlib import Path
from typing import Any

from .messages import coded

_COLORS = ["#ff8a5b", "#c084fc", "#38bdf8", "#34d399", "#fbbf24", "#f472b6", "#a3e635"]
_ID_RE = re.compile(r"[0-9a-f]{6,32}")
MAX_IMPORT_PROFILES = 50
MAX_IMPORT_DRINKS = 100


class ValidationError(ValueError):
    pass


def _clean_str(value: Any, field: str, *, limit: int = 60, required: bool = True) -> str:
    text = str(value or "").strip()
    if required and not text:
        raise coded(ValidationError, "field_required", field=field)
    return text[:limit]


class ProfileStore:
    def __init__(self, path: Path) -> None:
        self.path = path
        self._lock = threading.Lock()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        if not self.path.exists():
            self._write({"profiles": []})

    # -- persistence ---------------------------------------------------------
    def _read(self) -> dict[str, Any]:
        try:
            return json.loads(self.path.read_text("utf-8"))
        except (OSError, json.JSONDecodeError):
            return {"profiles": []}

    def _write(self, data: dict[str, Any]) -> None:
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), "utf-8")
        os.replace(tmp, self.path)

    def _find(self, data: dict[str, Any], profile_id: str) -> dict[str, Any]:
        for p in data["profiles"]:
            if p["id"] == profile_id:
                return p
        raise KeyError(profile_id)

    # -- profiles ------------------------------------------------------------
    def list(self) -> list[dict[str, Any]]:
        with self._lock:
            return self._read()["profiles"]

    def create(self, body: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            data = self._read()
            profile = {
                "id": uuid.uuid4().hex[:10],
                "name": _clean_str(body.get("name"), "name", limit=32),
                "emoji": _clean_str(body.get("emoji") or "☕", "emoji", limit=4),
                "color": _clean_str(
                    body.get("color") or _COLORS[len(data["profiles"]) % len(_COLORS)],
                    "color",
                    limit=16,
                ),
                "created_at": time.time(),
                "drinks": [],
            }
            data["profiles"].append(profile)
            self._write(data)
            return profile

    def update(self, profile_id: str, body: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            data = self._read()
            profile = self._find(data, profile_id)
            for key, limit in (("name", 32), ("emoji", 4), ("color", 16)):
                if key in body:
                    profile[key] = _clean_str(body[key], key, limit=limit)
            self._write(data)
            return profile

    def get(self, profile_id: str) -> dict[str, Any] | None:
        with self._lock:
            try:
                return self._find(self._read(), profile_id)
            except KeyError:
                return None

    def delete(self, profile_id: str) -> tuple[dict[str, Any], int]:
        """Remove a profile; returns it and its position, for "Undo"."""
        with self._lock:
            data = self._read()
            profile = self._find(data, profile_id)
            index = data["profiles"].index(profile)
            data["profiles"].pop(index)
            self._write(data)
            return profile, index

    def restore(self, raw: Any, index: Any, products: dict[str, Any]) -> dict[str, Any]:
        """Put back a profile removed a moment ago (Undo): same id, drinks and counters."""
        if not isinstance(raw, dict):
            raise coded(ValidationError, "import_bad_profile")
        drinks = raw.get("drinks") or []
        if not isinstance(drinks, list) or len(drinks) > MAX_IMPORT_DRINKS:
            raise coded(ValidationError, "import_bad_drinks", name=repr(raw.get("name")))
        with self._lock:
            data = self._read()
            pid = str(raw.get("id") or "")
            if not _ID_RE.fullmatch(pid) or any(p["id"] == pid for p in data["profiles"]):
                raise coded(ValidationError, "restore_conflict")
            profile = {
                "id": pid,
                "name": _clean_str(raw.get("name"), "name", limit=32),
                "emoji": _clean_str(raw.get("emoji") or "☕", "emoji", limit=4),
                "color": _clean_str(raw.get("color") or _COLORS[0], "color", limit=16),
                "created_at": _number(raw.get("created_at")) or time.time(),
                "brews": _count(raw.get("brews")),
                "drinks": [self._restored_drink(d, products) for d in drinks],
            }
            at = index if isinstance(index, int) and 0 <= index <= len(data["profiles"]) else len(data["profiles"])
            data["profiles"].insert(at, profile)
            self._write(data)
            return profile

    def _restored_drink(self, d: Any, products: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(d, dict) or not _ID_RE.fullmatch(str(d.get("id") or "")):
            raise coded(ValidationError, "import_bad_drink")
        return {
            "id": str(d["id"]),
            **self._drink_fields(d, products),
            "brews": _count(d.get("brews")),
            "last_brewed": _number(d.get("last_brewed")),
        }

    # -- drinks --------------------------------------------------------------
    @staticmethod
    def _drink_fields(body: dict[str, Any], products: dict[str, Any]) -> dict[str, Any]:
        product = _clean_str(body.get("product"), "product")
        if product not in products:
            raise coded(ValidationError, "unknown_product", product=product)
        allowed = {p["kind"]: p for p in products[product]["params"] if p["settable"]}
        params = {}
        for kind, value in (body.get("params") or {}).items():
            if kind not in allowed:
                raise coded(ValidationError, "param_unavailable", product=product, kind=kind)
            params[kind] = value
        presel = [str(x) for x in (body.get("preselections") or [])]
        unknown = set(presel) - set(products[product]["preselections"])
        if unknown:
            raise coded(ValidationError, "unknown_presel", product=product, options=", ".join(sorted(unknown)))
        return {
            "title": _clean_str(body.get("title") or product, "title", limit=40),
            "product": product,
            "params": params,
            "preselections": presel,
            "note": _clean_str(body.get("note"), "note", limit=140, required=False),
        }

    def add_drink(
        self, profile_id: str, body: dict[str, Any], products: dict[str, Any]
    ) -> dict[str, Any]:
        fields = self._drink_fields(body, products)
        with self._lock:
            data = self._read()
            profile = self._find(data, profile_id)
            drink = {"id": uuid.uuid4().hex[:10], **fields, "brews": 0, "last_brewed": None}
            profile["drinks"].append(drink)
            self._write(data)
            return drink

    def update_drink(
        self, profile_id: str, drink_id: str, body: dict[str, Any], products: dict[str, Any]
    ) -> dict[str, Any]:
        fields = self._drink_fields(body, products)
        with self._lock:
            data = self._read()
            profile = self._find(data, profile_id)
            for drink in profile["drinks"]:
                if drink["id"] == drink_id:
                    drink.update(fields)
                    self._write(data)
                    return drink
            raise KeyError(drink_id)

    def delete_drink(self, profile_id: str, drink_id: str) -> tuple[dict[str, Any], int]:
        """Remove a drink; returns it and its position, for "Undo"."""
        with self._lock:
            data = self._read()
            profile = self._find(data, profile_id)
            for index, drink in enumerate(profile["drinks"]):
                if drink["id"] == drink_id:
                    profile["drinks"].pop(index)
                    self._write(data)
                    return drink, index
            raise KeyError(drink_id)

    def restore_drink(self, profile_id: str, raw: Any, index: Any, products: dict[str, Any]) -> dict[str, Any]:
        """Put back a drink removed a moment ago (Undo), at its old place with its counters."""
        drink = self._restored_drink(raw, products)
        with self._lock:
            data = self._read()
            profile = self._find(data, profile_id)
            if any(d["id"] == drink["id"] for d in profile["drinks"]):
                raise coded(ValidationError, "restore_conflict")
            at = index if isinstance(index, int) and 0 <= index <= len(profile["drinks"]) else len(profile["drinks"])
            profile["drinks"].insert(at, drink)
            self._write(data)
            return drink

    def reorder_drinks(self, profile_id: str, ids: list[Any]) -> dict[str, Any]:
        """Put the drinks in the given order; ids not listed keep their place at the end."""
        with self._lock:
            data = self._read()
            profile = self._find(data, profile_id)
            by_id = {d["id"]: d for d in profile["drinks"]}
            wanted = [str(i) for i in ids if str(i) in by_id]
            if len(set(wanted)) != len(wanted):
                raise coded(ValidationError, "duplicate_drink_id")
            rest = [d for d in profile["drinks"] if d["id"] not in set(wanted)]
            profile["drinks"] = [by_id[i] for i in wanted] + rest
            self._write(data)
            return profile

    # -- backup --------------------------------------------------------------
    def export(self) -> dict[str, Any]:
        with self._lock:
            return {"format": "jura-profiles", "version": 1, "exported_at": time.time(),
                    "profiles": self._read()["profiles"]}

    def import_(self, body: dict[str, Any], products: dict[str, Any]) -> dict[str, int]:
        """Validate a backup and either replace every profile or add them next to the existing ones."""
        mode = body.get("mode")
        if mode not in ("replace", "merge"):
            raise coded(ValidationError, "import_mode")
        source = body.get("data")
        incoming = source.get("profiles") if isinstance(source, dict) else None
        if not isinstance(incoming, list) or not incoming:
            raise coded(ValidationError, "import_no_profiles")
        if len(incoming) > MAX_IMPORT_PROFILES:
            raise coded(ValidationError, "import_too_many", max=MAX_IMPORT_PROFILES)
        with self._lock:
            data = self._read()
            taken = set() if mode == "replace" else {p["id"] for p in data["profiles"]}
            cleaned, drinks_total = [], 0

            def new_id(old: Any) -> str:
                # Keep ids on a full restore so deep links (#/brew/…) still work.
                pid = str(old or "")
                if mode == "merge" or not _ID_RE.fullmatch(pid) or pid in taken:
                    pid = uuid.uuid4().hex[:10]
                taken.add(pid)
                return pid

            for raw in incoming:
                if not isinstance(raw, dict):
                    raise coded(ValidationError, "import_bad_profile")
                drinks = raw.get("drinks") or []
                if not isinstance(drinks, list) or len(drinks) > MAX_IMPORT_DRINKS:
                    raise coded(ValidationError, "import_bad_drinks", name=repr(raw.get("name")))
                profile = {
                    "id": new_id(raw.get("id")),
                    "name": _clean_str(raw.get("name"), "name", limit=32),
                    "emoji": _clean_str(raw.get("emoji") or "☕", "emoji", limit=4),
                    "color": _clean_str(raw.get("color") or _COLORS[0], "color", limit=16),
                    "created_at": _number(raw.get("created_at")) or time.time(),
                    "brews": _count(raw.get("brews")),
                    "drinks": [],
                }
                for d in drinks:
                    if not isinstance(d, dict):
                        raise coded(ValidationError, "import_bad_drink")
                    profile["drinks"].append({
                        "id": new_id(d.get("id")),
                        **self._drink_fields(d, products),
                        "brews": _count(d.get("brews")),
                        "last_brewed": _number(d.get("last_brewed")),
                    })
                drinks_total += len(profile["drinks"])
                cleaned.append(profile)
            data["profiles"] = cleaned if mode == "replace" else data["profiles"] + cleaned
            self._write(data)
        return {"profiles": len(cleaned), "drinks": drinks_total}

    def record_brew(self, profile_id: str | None, drink_id: str | None) -> None:
        if not profile_id:
            return
        with self._lock:
            data = self._read()
            try:
                profile = self._find(data, profile_id)
            except KeyError:
                return
            profile["brews"] = profile.get("brews", 0) + 1
            for drink in profile["drinks"]:
                if drink["id"] == drink_id:
                    drink["brews"] = drink.get("brews", 0) + 1
                    drink["last_brewed"] = time.time()
            self._write(data)


def _count(value: Any) -> int:
    return value if isinstance(value, int) and not isinstance(value, bool) and value >= 0 else 0


def _number(value: Any) -> float | None:
    return float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) and value > 0 else None
