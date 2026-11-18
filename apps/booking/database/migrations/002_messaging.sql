CREATE TABLE outbox (
  id uuid PRIMARY KEY,
  envelope jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_id uuid,
  lease_until timestamptz,
  sent_at timestamptz
);
CREATE INDEX outbox_pending ON outbox(created_at,id) WHERE sent_at IS NULL;
CREATE TABLE inbox_operations (
  operation text PRIMARY KEY,
  fingerprint text NOT NULL,
  results uuid[] NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE inbox_deliveries (
  id uuid PRIMARY KEY,
  operation text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
