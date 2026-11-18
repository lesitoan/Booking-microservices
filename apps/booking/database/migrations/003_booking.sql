CREATE TABLE bookings (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL,
  quote_id uuid NOT NULL UNIQUE,
  reservation_id uuid NOT NULL UNIQUE,
  room_id uuid NOT NULL,
  attempt_id uuid NOT NULL UNIQUE,
  snapshot jsonb NOT NULL,
  state text NOT NULL,
  reason_code text,
  hold_expires_at timestamptz,
  reservation_version integer,
  attempt_requested boolean NOT NULL DEFAULT false,
  allocation_id uuid,
  receipt_id uuid,
  financial_issues jsonb NOT NULL DEFAULT '[]',
  reservation_proof jsonb,
  instructions_closed boolean NOT NULL DEFAULT false,
  confirmed_at timestamptz,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX bookings_owner_recent ON bookings(owner_id,created_at DESC,id);

CREATE TABLE booking_sagas (
  id uuid PRIMARY KEY,
  booking_id uuid NOT NULL UNIQUE REFERENCES bookings(id),
  state text NOT NULL,
  step_deadline timestamptz,
  version integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX sagas_deadline ON booking_sagas(step_deadline) WHERE step_deadline IS NOT NULL;

CREATE TABLE saga_steps (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  saga_id uuid NOT NULL REFERENCES booking_sagas(id),
  kind text NOT NULL,
  message_id uuid UNIQUE,
  detail jsonb NOT NULL DEFAULT '{}',
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX saga_steps_history ON saga_steps(saga_id,id);

CREATE TABLE booking_recovery (
  id uuid PRIMARY KEY,
  booking_id uuid NOT NULL REFERENCES bookings(id),
  receipt_id uuid NOT NULL UNIQUE,
  compensation_key text NOT NULL UNIQUE,
  amount bigint NOT NULL CHECK (amount > 0),
  state text NOT NULL,
  reservation_proof jsonb,
  refund_id uuid,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE http_idempotency (
  actor_id uuid NOT NULL, operation text NOT NULL, resource text NOT NULL,
  key uuid NOT NULL, fingerprint text NOT NULL, status integer NOT NULL, body jsonb NOT NULL,
  created_at timestamptz NOT NULL, PRIMARY KEY(actor_id,operation,resource,key)
);
