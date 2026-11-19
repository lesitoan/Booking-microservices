#!/usr/bin/env bash
set -eu
for service in identity inventory booking payment; do
  pg_database="${service}_db"
  user_var="${service^^}_DB_USER"
  password_var="${service^^}_DB_PASSWORD"
  pg_user="${!user_var:-${service}_app}"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
    -v database="$pg_database" -v service_user="$pg_user" -v service_password="${!password_var}" <<'SQL'
CREATE ROLE :"service_user" LOGIN PASSWORD :'service_password';
CREATE DATABASE :"database" OWNER :"service_user";
REVOKE CONNECT, TEMP ON DATABASE :"database" FROM PUBLIC;
SQL
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$pg_database" <<'SQL'
REVOKE ALL ON SCHEMA public FROM PUBLIC;
SQL
done
