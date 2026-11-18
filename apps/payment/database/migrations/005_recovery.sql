CREATE TABLE payment_refunds (
  id uuid PRIMARY KEY,
  receipt_id uuid NOT NULL UNIQUE REFERENCES receipts(id),
  booking_id uuid,
  saga_id uuid,
  compensation_key text NOT NULL UNIQUE,
  provider_key text NOT NULL UNIQUE,
  amount bigint NOT NULL CHECK (amount>0),
  state text NOT NULL CHECK (state IN ('INTENT_STORED','SUBMITTING','PENDING','UNKNOWN','SUCCEEDED','FAILED','REJECTED')),
  provider_id text UNIQUE,
  last_error text,
  tries integer NOT NULL DEFAULT 0,
  next_run timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_id uuid,
  lease_until timestamptz,
  attention_sent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX refund_ready ON payment_refunds(next_run) WHERE state NOT IN ('SUCCEEDED','FAILED','REJECTED');
CREATE TABLE payment_reconcile_jobs (
  id uuid PRIMARY KEY,
  scope text NOT NULL,
  attempt_id uuid,
  receipt_id uuid,
  state text NOT NULL DEFAULT 'QUEUED',
  next_run timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_id uuid,
  lease_until timestamptz,
  tries integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX reconcile_active ON payment_reconcile_jobs(scope) WHERE state IN ('QUEUED','RUNNING');
CREATE TABLE payment_reconcile_cursor (
  singleton boolean PRIMARY KEY CHECK (singleton),
  provider_cursor uuid,
  checked_at timestamptz NOT NULL
);
CREATE TABLE http_idempotency (
  actor_id uuid NOT NULL, operation text NOT NULL, resource text NOT NULL,
  key uuid NOT NULL, fingerprint text NOT NULL, status integer NOT NULL, body jsonb NOT NULL,
  created_at timestamptz NOT NULL, PRIMARY KEY(actor_id,operation,resource,key)
);
CREATE TABLE payment_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid NOT NULL,
  operation text NOT NULL,
  resource_id uuid NOT NULL,
  reason text NOT NULL,
  result text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE test_provider_transactions (
  id uuid PRIMARY KEY,
  transfer jsonb NOT NULL
);
CREATE TABLE test_provider_refunds (
  provider_key text PRIMARY KEY,
  id uuid UNIQUE NOT NULL,
  transaction_id uuid NOT NULL,
  amount bigint NOT NULL,
  calls integer NOT NULL DEFAULT 1
);
