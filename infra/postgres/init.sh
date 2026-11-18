#!/usr/bin/env bash
set -eu
for service in identity inventory booking payment; do
  pg_database="${service}_db"
  pg_app="${service}_app"
  pg_migration="${service}_migration"
  app_var="${service^^}_DB_PASSWORD"
  migration_var="${service^^}_MIGRATION_PASSWORD"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
    -v database="$pg_database" -v app="$pg_app" -v migration="$pg_migration" \
    -v app_password="${!app_var}" -v migration_password="${!migration_var}" <<'SQL'
CREATE ROLE :"app" LOGIN PASSWORD :'app_password';
CREATE ROLE :"migration" LOGIN PASSWORD :'migration_password';
CREATE DATABASE :"database" OWNER :"migration";
REVOKE CONNECT, TEMP ON DATABASE :"database" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"database" TO :"app";
SQL
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$pg_database" \
    -v app="$pg_app" -v migration="$pg_migration" <<'SQL'
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO :"app";
ALTER DEFAULT PRIVILEGES FOR ROLE :"migration" IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"app";
ALTER DEFAULT PRIVILEGES FOR ROLE :"migration" IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO :"app";
SQL
done
