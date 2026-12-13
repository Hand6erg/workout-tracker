#!/usr/bin/env bash
# End-to-end test of backup.sh and restore.sh against `docker compose up`.
# Deletes the local compose database (docker compose down -v) – only run on a dev machine or in CI.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
export BACKUP_DIR="$(mktemp -d)"
API=http://localhost:8787
fail() { echo "test-backup.sh: FAIL: $*" >&2; exit 1; }
curl_() { curl -sS --noproxy '*' "$@"; }
wait_api() { for _ in $(seq 1 60); do curl_ -f "$API/health" >/dev/null 2>&1 && return 0; sleep 2; done; fail "API did not start"; }

docker compose up -d --quiet-pull ${NO_BUILD:+--no-build} >/dev/null 2>&1
wait_api
email="backup-$(date +%s)@test.dk"
token=$(curl_ -X POST "$API/auth/register" -H 'content-type: application/json' \
  -d "{\"email\":\"$email\",\"password\":\"hemmelig123\"}" | sed -E 's/.*"token":"([^"]+)".*/\1/')
curl_ -f -X PUT "$API/state" -H "authorization: Bearer $token" -H 'content-type: application/json' \
  -d '{"state":{"workouts":[{"id":"w1","name":"Backup-test"}]}}' >/dev/null

for d in 01 02 03 04 05 06 07 08 09; do BACKUP_DATE="2026-11-$d" server/scripts/backup.sh >/dev/null; done
count=$(ls "$BACKUP_DIR"/loeft-*.sql.gz | wc -l)
[ "$count" -eq 7 ] || fail "expected 7 backups after 9 runs, found $count"
[ ! -e "$BACKUP_DIR/loeft-2026-11-02.sql.gz" ] || fail "oldest backups were not removed"

docker compose down -v >/dev/null 2>&1
docker compose up -d --quiet-pull ${NO_BUILD:+--no-build} >/dev/null 2>&1
wait_api
curl_ "$API/state" -H "authorization: Bearer $token" | grep -q Backup-test && fail "database was not wiped"

server/scripts/restore.sh "$BACKUP_DIR/loeft-2026-11-09.sql.gz" >/dev/null
curl_ "$API/state" -H "authorization: Bearer $token" | grep -q Backup-test || fail "data is not back after restore"

if server/scripts/restore.sh /nonexistent.sql.gz 2>/dev/null; then fail "restore of a missing file must fail"; fi
if BACKUP_DATE=bad server/scripts/backup.sh 2>/dev/null; then fail "backup with a bad date must fail"; fi
rm -rf "$BACKUP_DIR"
echo "test-backup.sh: OK"
