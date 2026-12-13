#!/usr/bin/env bash
# Restore a Løft database backup made by backup.sh. Replaces the current data.
#   server/scripts/restore.sh backups/loeft-2026-12-07.sql.gz
# Set COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml on the server.
set -euo pipefail

fail() { echo "restore.sh: ERROR: $*" >&2; exit 1; }

[ $# -eq 1 ] || fail "usage: restore.sh <backup-file.sql.gz>"
[ -f "$1" ] || fail "no such file: $1"
file="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
gzip -t "$file" 2>/dev/null || fail "$1 is not a valid gzip backup"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
command -v docker >/dev/null || fail "docker is not installed"
docker compose exec -T db pg_isready -U loeft -d loeft >/dev/null || fail "the database is not running – start it with docker compose up -d db"

echo "restore.sh: restoring $file ..."
if ! gzip -dc "$file" | docker compose exec -T db psql -q -v ON_ERROR_STOP=1 --single-transaction -U loeft -d loeft >/dev/null; then
  fail "restore failed – the database was left unchanged"
fi
echo "restore.sh: done. Restart the API to be safe: docker compose restart api"
