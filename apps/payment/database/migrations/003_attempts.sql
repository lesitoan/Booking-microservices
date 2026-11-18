CREATE TABLE payment_attempt_intents (
  id uuid PRIMARY KEY,
  booking_id uuid NOT NULL UNIQUE,
  saga_id uuid NOT NULL,
  instructions_closed boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE SEQUENCE payment_code_seq MINVALUE 1 MAXVALUE 99999999 NO CYCLE;
CREATE TABLE payment_attempts (
  id uuid PRIMARY KEY REFERENCES payment_attempt_intents(id),
  owner_id uuid NOT NULL,
  reservation_id uuid NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  code text NOT NULL UNIQUE CHECK (code ~ '^BK[0-9]{8}$'),
  state text NOT NULL CHECK (state IN ('AWAITING_TRANSFER','RECEIVED','CLOSED','DECLINED_TEST','REVIEW_REQUIRED')),
  deadline timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
