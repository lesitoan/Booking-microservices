CREATE TABLE receipts (
  id uuid PRIMARY KEY,
  amount bigint NOT NULL CHECK (amount > 0),
  direction text NOT NULL CHECK (direction IN ('in','out')),
  bank text NOT NULL,
  account text NOT NULL,
  code text,
  reference text,
  bank_transaction_at timestamptz NOT NULL,
  observed_at timestamptz NOT NULL,
  attempt_id uuid REFERENCES payment_attempts(id),
  disposition text NOT NULL,
  mapping_state text NOT NULL DEFAULT 'WEBHOOK_ONLY',
  api_transaction_id uuid UNIQUE,
  bank_account_id uuid
);
CREATE INDEX receipts_attempt ON receipts(attempt_id,observed_at DESC);
CREATE INDEX receipts_match ON receipts(reference,bank_transaction_at,account,amount,direction);
CREATE TABLE provider_event_aliases (
  namespace text NOT NULL CHECK (namespace IN ('WEBHOOK','API')),
  provider_id text NOT NULL,
  receipt_id uuid NOT NULL REFERENCES receipts(id),
  verdict boolean NOT NULL,
  PRIMARY KEY (namespace,provider_id)
);
CREATE TABLE receipt_allocations (
  id uuid PRIMARY KEY,
  attempt_id uuid NOT NULL UNIQUE REFERENCES payment_attempts(id),
  receipt_id uuid NOT NULL UNIQUE REFERENCES receipts(id),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE payment_reviews (
  id uuid PRIMARY KEY,
  receipt_id uuid NOT NULL REFERENCES receipts(id),
  reason text NOT NULL,
  state text NOT NULL DEFAULT 'OPEN',
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(receipt_id,reason)
);
