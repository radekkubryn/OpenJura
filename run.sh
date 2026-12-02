#!/usr/bin/env bash
# Start the local Jura panel.
#   ./run.sh               -> real machine (credential "JuraE8" from jura-connect)
#   ./run.sh --simulator   -> built-in simulator, nothing is sent to the machine
#   ./run.sh pair <IP>     -> pair this computer with the machine (press OK on it)
set -euo pipefail
cd "$(dirname "$0")"

find_python() {
  for c in python3.14 python3.13 python3.12 python3.11 \
           /opt/homebrew/bin/python3.14 /opt/homebrew/bin/python3.13 \
           /opt/homebrew/bin/python3.12 /opt/homebrew/bin/python3.11 python3; do
    if command -v "$c" >/dev/null 2>&1 &&
       "$c" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)' 2>/dev/null; then
      echo "$c"; return 0
    fi
  done
  return 1
}

if [ ! -x .venv/bin/python ]; then
  PY=$(find_python) || { echo "Potrzebny Python >= 3.11 (np. brew install python@3.13)"; exit 1; }
  echo "→ Tworzę .venv ($PY)"
  "$PY" -m venv .venv
  .venv/bin/pip install -q --upgrade pip
  .venv/bin/pip install -q -r requirements.txt
fi

if [ "${1:-}" = "pair" ]; then
  shift
  ip="${1:?Podaj IP ekspresu, np. ./run.sh pair 192.168.68.113}"
  shift
  exec .venv/bin/jura-connect pair "$ip" --name JuraE8 --machine-type EF1120 --timeout 300 "$@"
fi

exec .venv/bin/python -m server.app "$@"
