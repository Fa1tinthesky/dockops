# Migrations as an image, for the Kubernetes Job (step 9): the SQL ships with the release instead of
# being mounted from a checkout. Same Postgres image as the database, because it carries psql.
FROM postgres:17.12@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9
WORKDIR /repo
COPY supabase/migrations supabase/migrations
COPY supabase/seed.sql supabase/seed.sql
COPY infra/db/migrate.sh infra/db/migrate.sh
USER postgres
CMD ["sh", "infra/db/migrate.sh"]
