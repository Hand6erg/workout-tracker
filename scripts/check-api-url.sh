#!/usr/bin/env bash
# Checks that the server address from VITE_API_URL ends up in the built app,
# and that a build without it contains no server address (offline-only app).
set -euo pipefail
cd "$(dirname "$0")/.."

URL="https://api-url-check.example.invalid"
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT

VITE_API_URL="$URL" npx --no-install vite build --logLevel error --outDir "$OUT/with" --emptyOutDir
if ! grep -rqF "$URL" "$OUT/with"; then
  echo "VITE_API_URL was not picked up by the build"; exit 1
fi

VITE_API_URL="" npx --no-install vite build --logLevel error --outDir "$OUT/without" --emptyOutDir
if grep -rqF "api-url-check" "$OUT/without"; then
  echo "Build without VITE_API_URL still contains a server address"; exit 1
fi

echo "VITE_API_URL check OK"
