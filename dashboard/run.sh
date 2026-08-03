#!/usr/bin/env bash
# TradeLogger dashboard launcher — Linux / macOS (incl. Kali).
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed."
  echo "Install it once from https://nodejs.org (LTS version), then run this again."
  echo "  Debian/Ubuntu/Kali: sudo apt install nodejs npm"
  echo "  macOS (Homebrew):   brew install node"
  exit 1
fi

exec node server.js "$@"
