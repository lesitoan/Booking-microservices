CREATE TABLE users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
  display_name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('CUSTOMER', 'ADMIN')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE refresh_families (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE TABLE refresh_tokens (
  token_hash text PRIMARY KEY,
  family_id uuid NOT NULL REFERENCES refresh_families(id),
  used_at timestamptz
);
CREATE INDEX refresh_tokens_family_idx ON refresh_tokens(family_id);
CREATE TABLE service_clients (
  id text PRIMARY KEY,
  scopes jsonb NOT NULL
);
INSERT INTO service_clients VALUES ('booking', '{"inventory":["quote:read","reservation:read"],"payment":["payment:read","receipt:read"]}');
CREATE TABLE identity_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  action text NOT NULL,
  user_id uuid REFERENCES users(id),
  family_id uuid REFERENCES refresh_families(id),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
