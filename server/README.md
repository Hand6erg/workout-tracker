# Løft API

Small Node 22 + TypeScript API (Hono + pg) with PostgreSQL.

## Run locally
Requires Docker Desktop. From the repo root:

```sh
docker compose up --build
curl http://localhost:8787/health   # → {"ok":true}
```

Data lives in the `db-data` Docker volume and survives restarts. `docker compose down -v` deletes it.

Settings (see `.env.example` in the repo root): copy to `.env` to change the database password,
`JWT_SECRET` (at least 32 random characters on a real server) and `CORS_ORIGINS`.

## Run on a server (production, HTTPS)
`docker-compose.prod.yml` adds [Caddy](https://caddyserver.com) in front of the API. Caddy gets and renews
an HTTPS certificate for `SITE_DOMAIN` by itself. Only ports 80 and 443 are published; the API and
PostgreSQL are only reachable inside the compose network. Memory limits fit a ~1 GB RAM VM.

```sh
cp .env.example .env   # then set real values – all four are required, there are no defaults
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
curl https://$SITE_DOMAIN/health   # → {"ok":true}
```

A missing value stops `docker compose` with a message naming it. Try it locally with `SITE_DOMAIN=localhost`
(Caddy then uses its own local certificate: `curl -k https://localhost/health`).

## Connect the app
The GitHub Pages builds (`main` and `staging`) read the server address from the repository variable
`LOEFT_API_URL`. Once the server answers on `https://<name>/health`:

1. GitHub → the repo → **Settings → Secrets and variables → Actions → Variables → New repository variable**.
2. Name `LOEFT_API_URL`, value `https://<name>` (no trailing slash needed, no path).
3. Add the Pages origin to `CORS_ORIGINS` in the server's `.env`: `https://hand6erg.github.io`.
4. Re-run the latest CI run on `main` (or merge anything) so the site is rebuilt.

The staging site uses the same server unless `LOEFT_API_URL_STAGING` is set. Log in on staging with a
separate test account (another e-mail), so test workouts never sync into the real account.

Without the variable the app is built exactly as before: offline only, and Profile says online saving
isn't set up. The address is not a secret, but it lives only in the variable – never in the repo.
`scripts/check-api-url.sh` (run in CI) checks that the address reaches the build.

## OverView screen (`GET /overview`)
A read-only training summary for the owner's stats screen ([Hand6erg/OverView](https://github.com/Hand6erg/OverView)):
workouts this week vs. goal, streak, last workout, pinned key lifts and recent records. It is computed with the
app's own logic (`src/lib/logic/overview.ts`), so the numbers match the app.

Turn it on in the server's `.env` (off when `OVERVIEW_TOKEN` is empty):

```sh
OVERVIEW_TOKEN=<openssl rand -hex 32>     # its own key – not a login, can only read the summary
OVERVIEW_USER_EMAIL=<the account to show>
```

```sh
curl -H "Authorization: Bearer $OVERVIEW_TOKEN" http://localhost:8787/overview
```

401 = wrong key, 404 `no_data` = that account hasn't synced yet. The response format is version 1; new fields may
be added, existing ones keep their meaning. Weeks and dates follow `TZ` (default `Europe/Copenhagen`).

The API image is built from the repo root (`docker build -f server/Dockerfile .`), because esbuild bundles that
logic from `src/lib` into `server/dist`.

## Backups
`server/scripts/backup.sh` saves the database (`pg_dump`) as `backups/loeft-YYYY-MM-DD.sql.gz` and keeps
the newest 7. `server/scripts/restore.sh <file>` puts a backup back (replaces the current data) –
also the way to move to another server. Both stop with an error message and a non-zero exit code on failure.

Nightly at 03:30 on the server (`crontab -e`; adjust the path):

```sh
30 3 * * * cd /home/azureuser/workout-tracker && COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml server/scripts/backup.sh >> $HOME/loeft-backup.log 2>&1
```

Optional settings: `BACKUP_DIR` (folder), `KEEP` (number of backups), `COMPOSE_FILE` (as above).

## Automatic updates
The server updates itself when `main` changes, so merging on GitHub is enough. `deploy/update.sh` checks GitHub every
5 minutes (systemd timer): nothing new → it does nothing. A new commit → `git pull` + `docker compose up -d --build`,
then it waits for `/health`. If the new version doesn't get healthy, it goes back to the previous commit, starts that
again, and skips the bad commit until a newer one arrives.

Install on the server (repo at `/srv/loeft`, owned by the user `loeft`, who is in the `docker` group – otherwise change
`User`, `WorkingDirectory` and `ExecStart` in `deploy/loeft-update.service`):

```sh
sudo cp deploy/loeft-update.service deploy/loeft-update.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now loeft-update.timer
systemctl list-timers loeft-update.timer      # next check
journalctl -u loeft-update.service -n 50      # what happened
sudo systemctl start loeft-update.service     # check right now
```

`deploy/test-update.sh` (run in CI) tests the script with a fake `docker`.

## Develop / test
```sh
docker run -d --name loeft-testdb -e POSTGRES_USER=loeft -e POSTGRES_PASSWORD=loeft \
  -e POSTGRES_DB=loeft_test -p 5433:5432 postgres:17-alpine
cd server && npm ci && npm run typecheck && npm test
```

Migrations are plain SQL files in `migrations/`, run in name order at startup.
