"""User profiles and their saved drinks, persisted to a JSON file."""

from __future__ import annotations

import json
import os
import threading
import time
import uuid
from pathlib import Path
from typing import Any

_COLORS = ["#ff8a5b", "#c084fc", "#38bdf8", "#34d399", "#fbbf24", "#f472b6", "#a3e635"]


class ValidationError(ValueError):
    pass


def _clean_str(value: Any, field: str, *, limit: int = 60, required: bool = True) -> str:
    text = str(value or "").strip()
    if required and not text:
        raise ValidationError(f"Pole '{field}' jest wymagane")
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

    def delete(self, profile_id: str) -> None:
        with self._lock:
            data = self._read()
            self._find(data, profile_id)
            data["profiles"] = [p for p in data["profiles"] if p["id"] != profile_id]
            self._write(data)

    # -- drinks --------------------------------------------------------------
    @staticmethod
    def _drink_fields(body: dict[str, Any], products: dict[str, Any]) -> dict[str, Any]:
        product = _clean_str(body.get("product"), "product")
        if product not in products:
            raise ValidationError(f"Nieznany napój: {product}")
        allowed = {p["kind"]: p for p in products[product]["params"] if p["settable"]}
        params = {}
        for kind, value in (body.get("params") or {}).items():
            if kind not in allowed:
                raise ValidationError(f"{product}: parametr {kind} nie jest dostępny")
            params[kind] = value
        presel = [str(x) for x in (body.get("preselections") or [])]
        unknown = set(presel) - set(products[product]["preselections"])
        if unknown:
            raise ValidationError(f"{product}: nieznane opcje {sorted(unknown)}")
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

    def delete_drink(self, profile_id: str, drink_id: str) -> None:
        with self._lock:
            data = self._read()
            profile = self._find(data, profile_id)
            before = len(profile["drinks"])
            profile["drinks"] = [d for d in profile["drinks"] if d["id"] != drink_id]
            if len(profile["drinks"]) == before:
                raise KeyError(drink_id)
            self._write(data)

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
