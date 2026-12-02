#!/usr/bin/env bash
# Start the local Jura panel on macOS / Linux (Windows: run.bat).
#   ./run.sh               -> real machine (credential "JuraE8" from jura-connect)
#   ./run.sh --simulator   -> built-in simulator, nothing is sent to the machine
#   ./run.sh pair <IP>     -> pair this computer with the machine (press OK on it)
# Everything else (OS detection, .venv, packages) is done by run.py.
set -euo pipefail
cd "$(dirname "$0")"

for c in python3.14 python3.13 python3.12 python3.11 \
         /opt/homebrew/bin/python3 /usr/local/bin/python3 python3 python; do
  if command -v "$c" >/dev/null 2>&1; then
    exec "$c" run.py "$@"
  fi
done

case "$(uname -s)" in
  Darwin) echo "Nie znalazłem Pythona. Zainstaluj go: brew install python@3.13" ;;
  Linux)  echo "Nie znalazłem Pythona. Zainstaluj python3 (>= 3.11) z menedżera pakietów, np. sudo apt install python3 python3-venv" ;;
  *)      echo "Nie znalazłem Pythona 3.11+." ;;
esac
exit 1
