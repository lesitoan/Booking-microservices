CREATE TABLE booking_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid NOT NULL,
  saga_id uuid NOT NULL REFERENCES booking_sagas(id),
  operation text NOT NULL,
  reason text NOT NULL,
  result text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
