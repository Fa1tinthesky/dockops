#!/bin/sh
# Playwright's web server: a fresh dockops_e2e database (migrated and seeded with the same scripts as
# make migrate / make seed), then the production build on 127.0.0.1:3100. Dev data is never touched.
# Needs DATABASE_URL and PGPASSWORD (make e2e sets both) and a build (pnpm --filter web build).
set -eu
cd "$(dirname "$0")/.."
root=../..
: "${DATABASE_URL:?set DATABASE_URL}"
e2e_url="${DATABASE_URL%/*}/dockops_e2e"
export PGOPTIONS="-c client_min_messages=warning"

psql -d "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -c "drop database if exists dockops_e2e with (force)" -c "create database dockops_e2e"
DATABASE_URL="$e2e_url" sh "$root/infra/db/migrate.sh" "$root/supabase/migrations" >/dev/null
psql -d "$e2e_url" -X -q -v ON_ERROR_STOP=1 --single-transaction -f "$root/supabase/seed.sql"

# The standalone build leaves static files out, as the Dockerfile shows; put them where server.js looks.
rm -rf .next/standalone/apps/web/.next/static
cp -r .next/static .next/standalone/apps/web/.next/static

export DATABASE_URL="$e2e_url" PORT=3100 HOSTNAME=127.0.0.1 ALLOWED_ORIGINS=http://127.0.0.1:3100 LOG_LEVEL=warn
exec node .next/standalone/apps/web/server.js
