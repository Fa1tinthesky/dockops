#!/bin/sh
# Apply supabase/migrations/*.sql in filename order. Each file commits together with its bookkeeping row,
# or not at all. Bookkeeping uses the table the Supabase CLI uses, so `supabase migration list` agrees.
# Usage: DATABASE_URL=postgres://user@host:port/db PGPASSWORD=... migrate.sh [migrations-dir]
set -eu
export PGOPTIONS="${PGOPTIONS:--c client_min_messages=warning}" # hide "already exists, skipping" notices
: "${DATABASE_URL:?set DATABASE_URL}"
dir="${1:-supabase/migrations}"

run() { psql -d "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }

run -c "create schema if not exists supabase_migrations;
        create table if not exists supabase_migrations.schema_migrations
          (version text primary key, statements text[], name text);"

for file in "$dir"/*.sql; do
  base=$(basename "$file" .sql)
  version=${base%%_*}
  name=${base#*_}
  # Both values are interpolated into SQL below, so only accept what our own file names look like.
  case "$version" in '' | *[!0-9]*) echo "bad migration file name: $file" >&2; exit 1 ;; esac
  case "$name" in '' | *[!a-z0-9_]*) echo "bad migration file name: $file" >&2; exit 1 ;; esac

  if [ -n "$(run -tA -c "select 1 from supabase_migrations.schema_migrations where version = '$version'")" ]; then
    continue
  fi
  echo "applying $base"
  {
    cat "$file"
    printf "\ninsert into supabase_migrations.schema_migrations (version, name) values ('%s', '%s');\n" "$version" "$name"
  } | run --single-transaction -f -
done
echo "migrations up to date"
