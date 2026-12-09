#!/bin/sh
# Database tests on a throwaway database, so dev data is never touched:
# migrate twice (the second run must be a no-op), seed, run supabase/tests/*.sql, drop the database.
# Usage: DATABASE_URL=postgres://user@host:port/db PGPASSWORD=... test.sh   (the role needs CREATEDB)
set -eu
export PGOPTIONS="${PGOPTIONS:--c client_min_messages=warning}" # hide "already exists, skipping" notices
: "${DATABASE_URL:?set DATABASE_URL}"
root=$(cd "$(dirname "$0")/../.." && pwd)
admin_url=$DATABASE_URL
test_db=dockops_test
test_url=$(printf '%s' "$admin_url" | sed "s#/[^/?]*\$#/$test_db#")

admin() { psql -d "$admin_url" -X -q -v ON_ERROR_STOP=1 "$@"; }
on_test() { psql -d "$test_url" -X -q -v ON_ERROR_STOP=1 "$@"; }

admin -c "drop database if exists $test_db with (force)" -c "create database $test_db"
trap 'admin -c "drop database if exists $test_db with (force)"' EXIT

DATABASE_URL=$test_url sh "$root/infra/db/migrate.sh" "$root/supabase/migrations"
second=$(DATABASE_URL=$test_url sh "$root/infra/db/migrate.sh" "$root/supabase/migrations")
case "$second" in *applying*) echo "FAIL: second migrate run applied files again" >&2; exit 1 ;; esac
echo "ok   migrate is idempotent"

on_test --single-transaction -f "$root/supabase/seed.sql"
echo "ok   seed loaded"

for t in "$root"/supabase/tests/*.sql; do
  on_test -f "$t"
  echo "ok   $(basename "$t")"
done
echo "database tests passed"
