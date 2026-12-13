#!/usr/bin/env bash
# Updates Løft on the server when `origin/main` has moved (#1090). Run every 5 minutes by
# deploy/loeft-update.timer, so the owner only merges on GitHub.
#
#   1. git fetch; nothing new → exit 0 without touching anything.
#   2. Fast-forward to the new commit and `docker compose up -d --build`.
#   3. Wait for the API's /health. If it never gets healthy: go back to the previous commit,
#      start that again, remember the bad commit (so it isn't retried every 5 minutes) and exit 1.
#
# Settings (environment): REPO_DIR (default: this repo), BRANCH (main), COMPOSE_FILE
# (docker-compose.yml:docker-compose.prod.yml), HEALTH_TIMEOUT in seconds (180).
set -euo pipefail

REPO_DIR="${REPO_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
BRANCH="${BRANCH:-main}"
export COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml:docker-compose.prod.yml}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-180}"
cd "$REPO_DIR"

log() { echo "loeft-update: $*"; }

# Never run twice at the same time (a slow build can take longer than 5 minutes)
if command -v flock >/dev/null; then
  exec 9>"$REPO_DIR/.update.lock"
  flock -n 9 || { log "another update is running"; exit 0; }
fi

deploy() { docker compose up -d --build --remove-orphans; }

healthy() {
  local waited=0
  while [ "$waited" -lt "$HEALTH_TIMEOUT" ]; do
    if docker compose exec -T api wget -qO- http://127.0.0.1:8787/health 2>/dev/null | grep -q '"ok":true'; then
      return 0
    fi
    sleep 5
    waited=$((waited + 5))
  done
  return 1
}

git fetch --quiet origin "$BRANCH"
old="$(git rev-parse HEAD)"
new="$(git rev-parse "origin/$BRANCH")"

if [ "$old" = "$new" ]; then
  exit 0
fi
if [ -f .update-bad ] && [ "$(cat .update-bad)" = "$new" ]; then
  exit 0 # Already failed once – wait for the next commit
fi
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  log "local changes in $REPO_DIR – not updating"
  exit 1
fi

log "updating ${old:0:7} → ${new:0:7}"
git merge --quiet --ff-only "origin/$BRANCH"
if deploy && healthy; then
  rm -f .update-bad
  log "running ${new:0:7}"
  exit 0
fi

log "${new:0:7} is not healthy – rolling back to ${old:0:7}"
echo "$new" >.update-bad
git reset --quiet --hard "$old"
if deploy && healthy; then
  log "rolled back to ${old:0:7}"
else
  log "rollback to ${old:0:7} is not healthy either – check 'docker compose logs'"
fi
exit 1
