#!/usr/bin/env bash
# Nightly backup of the Løft database: pg_dump inside the db container,
# gzipped to $BACKUP_DIR/loeft-YYYY-MM-DD.sql.gz, keeping the newest $KEEP files.
#   server/scripts/backup.sh
# Settings (environment variables, all optional):
#   BACKUP_DIR    where backups go (default: <repo>/backups)
#   KEEP          how many daily backups to keep (default: 7)
#   COMPOSE_FILE  e.g. docker-compose.yml:docker-compose.prod.yml on the server
#   BACKUP_DATE   date used in the file name (default: today, YYYY-MM-DD)
set -euo pipefail

fail() { echo "backup.sh: ERROR: $*" >&2; exit 1; }

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/backups}"
KEEP="${KEEP:-7}"
BACKUP_DATE="${BACKUP_DATE:-$(date +%F)}"

[[ "$BACKUP_DATE" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || fail "BACKUP_DATE must look like 2026-12-31, got '$BACKUP_DATE'"
[[ "$KEEP" =~ ^[1-9][0-9]*$ ]] || fail "KEEP must be a positive number, got '$KEEP'"
command -v docker >/dev/null || fail "docker is not installed"
mkdir -p "$BACKUP_DIR" || fail "cannot create $BACKUP_DIR"

file="$BACKUP_DIR/loeft-$BACKUP_DATE.sql.gz"
tmp="$file.partial"
trap 'rm -f "$tmp"' EXIT

if ! docker compose exec -T db pg_dump -U loeft -d loeft --clean --if-exists --no-owner | gzip -9 > "$tmp"; then
  fail "pg_dump failed – is the database running? (docker compose ps)"
fi
gzip -t "$tmp" || fail "the backup file is damaged"
[ "$(gzip -dc "$tmp" | head -c 100 | wc -c)" -gt 0 ] || fail "the backup is empty"
mv "$tmp" "$file"
echo "backup.sh: saved $file ($(du -h "$file" | cut -f1))"

# Keep only the newest $KEEP backups (file names sort by date).
mapfile -t old < <(ls -1 "$BACKUP_DIR"/loeft-????-??-??.sql.gz | sort -r | tail -n +"$((KEEP + 1))")
for f in "${old[@]}"; do
  rm -f -- "$f" && echo "backup.sh: removed old backup $f"
done
