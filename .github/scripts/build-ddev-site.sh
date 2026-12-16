#!/usr/bin/env bash
# Builds the app the suite runs against, in a DDEV project of type generic: an
# app made with the official installer (create-adonisjs) from one of the
# official starter kits, with its login and sign-up, its packages installed in
# the web container (Node.js 24), built for production (`node ace build`) and
# served by the web container as a daemon at https://<PROJECT_NAME>.ddev.site.
#
#   hypermedia  server-rendered pages (templates and a little JavaScript)
#   react       a single-page app (React, through Inertia)
#   vue         a single-page app (Vue, through Inertia)
#
# The pack adds one route of its own to the app (/failing, a page that fails,
# for the steps of a server error) and a seeder that writes the accounts below.
# The app keeps its accounts in SQLite (the kits' default).
#
# Settings (environment variables, all optional):
#   PROJECT_NAME      the DDEV project name                          (default adonisjssteps)
#   SITE_DIR          the project folder                             (default a new temporary folder)
#   KIT               hypermedia, react or vue                       (default hypermedia)
#   KITS_REF          the commit of the official starter kits        (default below)
#   CREATE_VERSION    the release of create-adonisjs                 (default 3.4.1)
#   SERVER_MODE       production (node ace build, then the build) or
#                     development (node ace serve --hmr)             (default production)
#   ACCOUNT_PASSWORD  the password of the accounts below             (default dD.123123ddd)
#   MEMORY_LIMIT      the memory cap of the web container            (default 1536m)
#   ACCOUNTS_ONLY     1: build nothing; write the accounts below again
#   SERVE_ONLY        1: build nothing; serve the app in SITE_DIR in SERVER_MODE
#                     (production builds it again first)
#   COUNTS_ONLY       1: build nothing; print the accounts the app holds, one
#                     line each (a run must leave them as it found them)
#
# The accounts are configuration: this script writes them (the seeder) and
# cucumber.js names them; the features never create or delete accounts. Both
# have the same rights: the kits have no roles.
#   administrator  administrator@example.com  Administrator
#   editor         editor@example.com         Editor
#
# Nothing is installed that the app does not bring: no hosted service, no
# account at any vendor, no telemetry.
set -euo pipefail

PROJECT_NAME="${PROJECT_NAME:-adonisjssteps}"
KIT="${KIT:-hypermedia}"
KITS_REF="${KITS_REF:-efc5e3183fc6d4bd6fd1ae8e2fa2ba99dad0717f}"
CREATE_VERSION="${CREATE_VERSION:-3.4.1}"
SERVER_MODE="${SERVER_MODE:-production}"
ACCOUNT_PASSWORD="${ACCOUNT_PASSWORD:-dD.123123ddd}"
MEMORY_LIMIT="${MEMORY_LIMIT:-1536m}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE_DIR="${SITE_DIR:-$(mktemp -d)}"
HOST="${PROJECT_NAME}.ddev.site"
SITE_URL="https://${HOST}"
APP_DIR=/var/www/html/site
ACCOUNTS='[{"email":"administrator@example.com","fullName":"Administrator"},{"email":"editor@example.com","fullName":"Editor"}]'

case "$KIT" in
  hypermedia) KIT_PATH=hypermedia ;;
  react) KIT_PATH=inertia-react ;;
  vue) KIT_PATH=inertia-vue ;;
  *) echo "KIT is hypermedia, react or vue, not \"$KIT\"." >&2; exit 1 ;;
esac
case "$SERVER_MODE" in
  production|development) ;;
  *) echo "SERVER_MODE is production or development, not \"$SERVER_MODE\"." >&2; exit 1 ;;
esac

mkdir -p "$SITE_DIR"
SITE_DIR="$(cd "$SITE_DIR" && pwd)"
cd "$SITE_DIR"

# A command in a folder of the web container, with stdin closed (an open stdin
# pipe keeps some tools waiting for input when this runs in the background).
in_dir() {
  local dir="$1"; shift
  ddev exec -d "$dir" "$@" </dev/null
}

# The folder the app runs from: the production build, or the source for the
# development server.
run_dir() {
  if [ "$SERVER_MODE" = "production" ]; then echo "$APP_DIR/build"; else echo "$APP_DIR"; fi
}

# The settings of the app (.env) in the folder it runs from.
write_env() {
  local dir="$1" mode="$2" key
  key="$(grep '^APP_KEY=' "$SITE_DIR/site/.env" | cut -d= -f2-)"
  cat > "$SITE_DIR/${dir#/var/www/html/}/.env" <<ENVEOF
TZ=UTC
PORT=3333
HOST=0.0.0.0
NODE_ENV=${mode}
LOG_LEVEL=info
APP_KEY=${key}
APP_URL=${SITE_URL}
SESSION_DRIVER=cookie
DB_DATABASE=db.sqlite3
ENVEOF
}

# The accounts (see the header), written by the seeder of this repository.
write_accounts() {
  local dir seeder
  dir="$(run_dir)"
  if [ "$SERVER_MODE" = "production" ]; then seeder=./database/seeders/webship_accounts_seeder.js; else seeder=./database/seeders/webship_accounts_seeder.ts; fi
  in_dir "$dir" "WEBSHIP_ACCOUNTS='$ACCOUNTS' ACCOUNT_PASSWORD='$ACCOUNT_PASSWORD' node ace db:seed --files=$seeder"
}

# Wait until the app's server answers on its own port in the web container.
wait_for_server() {
  local attempt
  for attempt in $(seq 1 90); do
    if ddev exec "curl -fsS -o /dev/null http://127.0.0.1:3333/" </dev/null >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  echo "The app's server did not answer; its last lines:" >&2
  docker logs --tail 40 "ddev-${PROJECT_NAME}-web" 2>&1 | tail -40 >&2 || true
  return 1
}

# Stop the app's server and wait until port 3333 is free.
stop_server() {
  ddev exec "supervisorctl stop webextradaemons:adonisjs" </dev/null >/dev/null 2>&1 || true
  ddev exec 'for i in $(seq 1 20); do fuser 3333/tcp >/dev/null 2>&1 || exit 0; sleep 1; done; fuser -k -TERM 3333/tcp >/dev/null 2>&1; sleep 2; fuser -k -KILL 3333/tcp >/dev/null 2>&1; exit 0' </dev/null || true
}

# The database of the folder the app runs from: migrated, with the accounts.
prepare_database() {
  local dir
  dir="$(run_dir)"
  in_dir "$dir" "mkdir -p tmp && node ace migration:run --force"
  write_accounts
}

# Serve the app the way SERVER_MODE says: the production build (built again
# first, its packages installed, its database migrated) or the development
# server.
serve() {
  stop_server
  echo "$SERVER_MODE" > "$SITE_DIR/.ddev/adonisjs-mode"
  if [ "$SERVER_MODE" = "production" ]; then
    echo "Building the app for production (node ace build)."
    # The database of an earlier build is kept: the accounts and what a run left.
    if [ -f "$SITE_DIR/site/build/tmp/db.sqlite3" ]; then cp "$SITE_DIR/site/build/tmp/db.sqlite3" "$SITE_DIR/.ddev/adonisjs-db.sqlite3"; fi
    in_dir "$APP_DIR" "node ace build"
    write_env "$APP_DIR/build" production
    # --ignore-scripts: the SQLite driver ships prebuilt binaries; its install
    # script would compile it again, with tools the container does not have.
    in_dir "$APP_DIR/build" "npm ci --omit=dev --ignore-scripts --no-audit --no-fund"
    mkdir -p "$SITE_DIR/site/build/tmp"
    if [ -f "$SITE_DIR/.ddev/adonisjs-db.sqlite3" ]; then mv "$SITE_DIR/.ddev/adonisjs-db.sqlite3" "$SITE_DIR/site/build/tmp/db.sqlite3"; fi
  else
    write_env "$APP_DIR" development
  fi
  prepare_database
  ddev exec "supervisorctl start webextradaemons:adonisjs" </dev/null
  wait_for_server
}

# The accounts the app holds, one line each (email and name).
counts() {
  in_dir "$(run_dir)" "node -e \"const D=require('better-sqlite3');const db=new D('tmp/db.sqlite3',{readonly:true});for(const r of db.prepare('select email, full_name from users order by email').all())console.log(r.email, r.full_name)\""
}

if [ "${ACCOUNTS_ONLY:-}" = "1" ]; then
  SERVER_MODE="$(cat "$SITE_DIR/.ddev/adonisjs-mode" 2>/dev/null || echo "$SERVER_MODE")"
  write_accounts
  exit 0
fi
if [ "${SERVE_ONLY:-}" = "1" ]; then
  serve
  echo "Serving the $KIT kit ($SERVER_MODE) at $SITE_URL"
  exit 0
fi
if [ "${COUNTS_ONLY:-}" = "1" ]; then
  SERVER_MODE="$(cat "$SITE_DIR/.ddev/adonisjs-mode" 2>/dev/null || echo "$SERVER_MODE")"
  counts
  exit 0
fi

# A project of this name somewhere else is somebody else's: never touch it.
if ddev describe "$PROJECT_NAME" -j </dev/null >/dev/null 2>&1; then
  EXISTING="$(ddev describe "$PROJECT_NAME" -j </dev/null 2>/dev/null | python3 -c "import json,sys; print(json.load(sys.stdin)['raw']['approot'])" || true)"
  if [ -n "$EXISTING" ] && [ "$EXISTING" != "$SITE_DIR" ]; then
    echo "A DDEV project named $PROJECT_NAME already lives at $EXISTING. Choose another PROJECT_NAME, or delete that project first." >&2
    exit 1
  fi
fi

# A generic project with no database container: the web container runs no web
# server of its own; the router sends ports 80 and 443 of the project's address
# to the app's server.
ddev config --project-type=generic --webserver-type=generic --docroot="" --project-name="$PROJECT_NAME" \
  --nodejs-version=24 --omit-containers=db </dev/null

# The app's server: the production build, or the development server when
# .ddev/adonisjs-mode says so. It waits for the build rather than fail.
cat > .ddev/adonisjs-serve.sh <<'SERVEEOF'
#!/usr/bin/env bash
# Serves the app on port 3333: its production build (build/bin/server.js), or the development
# server (node ace serve --hmr) when .ddev/adonisjs-mode says "development". Run by the web
# container's supervisor.
mode="$(cat /var/www/html/.ddev/adonisjs-mode 2>/dev/null || echo production)"
if [ "$mode" = "development" ]; then
  cd /var/www/html/site 2>/dev/null && [ -f .env ] || { sleep 5; exit 1; }
  # The development server answers at the project's address, not only at localhost.
  export __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=.ddev.site
  exec node ace serve --hmr
fi
cd /var/www/html/site/build 2>/dev/null && [ -f bin/server.js ] && [ -d node_modules ] && [ -f .env ] || { sleep 5; exit 1; }
exec node bin/server.js
SERVEEOF
chmod +x .ddev/adonisjs-serve.sh
echo "$SERVER_MODE" > .ddev/adonisjs-mode

cat > .ddev/config.adonisjs.yaml <<'YAMLEOF'
# The app in this project. The web container serves no files of its own: the router sends ports
# 80 and 443 of the project's address to the app's server on port 3333, which the web container
# runs as a daemon (.ddev/adonisjs-serve.sh).
web_extra_exposed_ports:
  - name: adonisjs
    container_port: 3333
    http_port: 80
    https_port: 443
web_extra_daemons:
  - name: adonisjs
    command: "bash /var/www/html/.ddev/adonisjs-serve.sh"
    directory: /var/www/html
YAMLEOF

# A memory cap, so a build on a shared machine never takes more than its share.
cat > .ddev/docker-compose.memory.yaml <<YAMLEOF
services:
  web:
    mem_limit: ${MEMORY_LIMIT}
YAMLEOF

ddev start -y </dev/null

# The app, in site/: the official installer with the starter kit at KITS_REF.
stop_server
rm -rf "$SITE_DIR/site"
in_dir /var/www/html "npx -y create-adonisjs@${CREATE_VERSION} site --kit=github:adonisjs/starter-kits/${KIT_PATH}#${KITS_REF} --pkg=npm --skip-migrations"
cat "$REPO_DIR/site/failing-route.ts" >> "$SITE_DIR/site/start/routes.ts"
mkdir -p "$SITE_DIR/site/database/seeders"
cp "$REPO_DIR/site/webship_accounts_seeder.ts" "$SITE_DIR/site/database/seeders/"

serve

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=$SITE_URL" >> "$GITHUB_ENV"
fi
RELEASE="$(in_dir "$APP_DIR" "node -p \"JSON.parse(require('fs').readFileSync('node_modules/@adonisjs/core/package.json')).version\"" 2>/dev/null | tr -d '\r' || true)"
echo "Built the ${KIT} kit on @adonisjs/core ${RELEASE:-(unknown)} (${SERVER_MODE}) at $SITE_URL"
