"""Compare the panel dictionaries with the Polish source: missing/extra keys, placeholders.

Usage: python tools/check_locales.py   (exit code 1 when something is wrong)

Also checks that every key the code asks for (tr("...") with a literal key)
exists in pl.js. Keys built at run time (alert.<name>, drink.<name>…) fall
back to a readable name, so they are not required.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / "web" / "js"
ENTRY = re.compile(r'^\s*"([^"]+)":\s*(.+?),?\s*$')
PLACEHOLDER = re.compile(r"\{(\w+)\}")
# Keys whose code passes several forms of one value; a dictionary may use either.
ALTERNATIVES = {"drink.double": {"name", "lower"}}
USED = re.compile(r"""\btr(?:Opt|h)?\(\s*"([a-z_.\-0-9]+)\"""")


def load(path: Path) -> dict[str, tuple[str, set[str], set[str]]]:
    """key -> (raw value, placeholders, plural forms)."""
    out = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        m = ENTRY.match(line)
        if not m:
            continue
        key, raw = m.groups()
        forms = set(re.findall(r"\b(zero|one|two|few|many|other):", raw)) if raw.startswith("{") else set()
        out[key] = (raw, set(PLACEHOLDER.findall(raw)), forms)
    return out


def main() -> int:
    locales = WEB / "locales"
    base = load(locales / "pl.js")
    problems = 0
    for path in sorted(locales.glob("*.js")):
        if path.name == "pl.js":
            continue
        other = load(path)
        missing = sorted(set(base) - set(other))
        extra = sorted(set(other) - set(base))
        wrong = [
            (k, sorted(base[k][1]), sorted(other[k][1]))
            for k in sorted(set(base) & set(other))
            if base[k][1] != other[k][1]
            and not (k in ALTERNATIVES and base[k][1] | other[k][1] <= ALTERNATIVES[k])
        ]
        plural = [k for k in sorted(set(base) & set(other)) if base[k][2] and "other" not in other[k][2]]
        print(f"{path.name}: {len(other)} keys, missing {len(missing)}, extra {len(extra)}, "
              f"placeholder mismatches {len(wrong)}, plurals without 'other' {len(plural)}")
        for k in missing:
            print(f"  missing  {k}")
        for k in extra:
            print(f"  extra    {k}")
        for k, a, b in wrong:
            print(f"  {{}}       {k}: pl {a} vs {b}")
        for k in plural:
            print(f"  plural   {k}")
        problems += len(missing) + len(extra) + len(wrong) + len(plural)
    used = set()
    for js in WEB.glob("*.js"):
        used |= set(USED.findall(js.read_text(encoding="utf-8")))
    unknown = sorted(k for k in used if k not in base)
    print(f"code: {len(used)} literal keys, {len(unknown)} not in pl.js")
    for k in unknown:
        print(f"  unknown  {k}")
    problems += len(unknown)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
