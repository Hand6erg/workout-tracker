#!/usr/bin/env bash
# Tests deploy/update.sh without Docker (#1090): a throwaway git "origin" + clone, and a fake `docker`
# whose /health fails while the checked-out commit contains a file named BROKEN.
set -euo pipefail
SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/update.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
fail() { echo "test-update.sh: FAIL: $*" >&2; exit 1; }

mkdir -p "$TMP/bin"
cat >"$TMP/bin/docker" <<'FAKE'
#!/usr/bin/env bash
echo "docker $*" >>"$DOCKER_LOG"
if [ "$1 $2" = "compose exec" ]; then
  [ -e BROKEN ] && exit 1
  echo '{"ok":true}'
fi
exit 0
FAKE
chmod +x "$TMP/bin/docker"
export PATH="$TMP/bin:$PATH" DOCKER_LOG="$TMP/docker.log" HEALTH_TIMEOUT=5
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t

git init -q --bare -b main "$TMP/origin.git"
git clone -q "$TMP/origin.git" "$TMP/work" 2>/dev/null
git clone -q "$TMP/origin.git" "$TMP/server" 2>/dev/null || true
commit() { (cd "$TMP/work" && "$@" && git add -A && git commit -qm "$1 $2" && git push -q origin HEAD:main); }
commit touch a
(cd "$TMP/server" && git pull -q origin main)
run() { REPO_DIR="$TMP/server" "$SCRIPT" >"$TMP/out" 2>&1; }
head_() { git -C "$TMP/server" rev-parse --short HEAD; }

# 1. Nothing new → exit 0, no docker calls
: >"$DOCKER_LOG"
run || fail "no-op run failed: $(cat "$TMP/out")"
[ ! -s "$DOCKER_LOG" ] || fail "no-op run called docker"

# 2. New commit → updated and deployed
commit touch b
run || fail "update failed: $(cat "$TMP/out")"
[ -e "$TMP/server/b" ] || fail "new commit not checked out"
grep -q "compose up -d --build" "$DOCKER_LOG" || fail "did not deploy"
good="$(head_)"

# 3. Bad commit → rolled back to the good one, exit 1
commit touch BROKEN
if run; then fail "bad commit reported success"; fi
[ "$(head_)" = "$good" ] || fail "not rolled back (HEAD $(head_), expected $good)"
grep -q "rolled back" "$TMP/out" || fail "no rollback message: $(cat "$TMP/out")"

# 4. The same bad commit is not retried
: >"$DOCKER_LOG"
run || fail "known bad commit made the run fail"
[ ! -s "$DOCKER_LOG" ] || fail "known bad commit was deployed again"

# 5. A fix after the bad commit is picked up
commit rm BROKEN
run || fail "fix not deployed: $(cat "$TMP/out")"
[ ! -e "$TMP/server/BROKEN" ] || fail "fix not checked out"

echo "update.sh test OK"
