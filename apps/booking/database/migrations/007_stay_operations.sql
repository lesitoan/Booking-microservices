ALTER TABLE bookings
  ADD COLUMN scheduled_check_in_at timestamptz,
  ADD COLUMN scheduled_check_out_at timestamptz,
  ADD COLUMN checked_in_at timestamptz,
  ADD COLUMN checked_out_at timestamptz;

UPDATE bookings
SET scheduled_check_in_at = ((snapshot->>'checkIn')::date + TIME '12:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
    scheduled_check_out_at = ((snapshot->>'checkOut')::date + TIME '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh';

ALTER TABLE bookings
  ALTER COLUMN scheduled_check_in_at SET NOT NULL,
  ALTER COLUMN scheduled_check_out_at SET NOT NULL,
  ADD CONSTRAINT bookings_scheduled_stay_order
    CHECK (scheduled_check_out_at > scheduled_check_in_at),
  ADD CONSTRAINT bookings_actual_stay_order
    CHECK (checked_out_at IS NULL OR (checked_in_at IS NOT NULL AND checked_out_at >= checked_in_at));

CREATE INDEX bookings_arrivals ON bookings(scheduled_check_in_at, id)
  WHERE state = 'CONFIRMED' AND checked_in_at IS NULL;
CREATE INDEX bookings_departures ON bookings(scheduled_check_out_at, id)
  WHERE state = 'CONFIRMED' AND checked_in_at IS NOT NULL AND checked_out_at IS NULL;

CREATE TABLE booking_cancellations (
  id uuid PRIMARY KEY,
  booking_id uuid NOT NULL REFERENCES bookings(id),
  requested_by uuid NOT NULL,
  source text NOT NULL CHECK (source IN ('CUSTOMER', 'ADMIN')),
  requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  reason text,
  status text NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  refund_percent smallint NOT NULL CHECK (refund_percent IN (0, 80, 100)),
  refund_amount bigint NOT NULL CHECK (refund_amount >= 0),
  refund_state text CHECK (refund_state IN ('PENDING', 'SUCCEEDED', 'REQUIRES_ATTENTION')),
  refund_id uuid,
  decided_by uuid,
  decided_at timestamptz,
  decision_reason text,
  CHECK ((status = 'PENDING' AND decided_by IS NULL AND decided_at IS NULL)
    OR (status <> 'PENDING' AND decided_by IS NOT NULL AND decided_at IS NOT NULL)),
  CHECK ((refund_percent = 0 AND refund_amount = 0)
    OR (refund_percent > 0 AND refund_amount > 0)),
  CHECK (refund_state IS NULL OR (status = 'APPROVED' AND refund_amount > 0))
);

CREATE UNIQUE INDEX booking_cancellations_active ON booking_cancellations(booking_id)
  WHERE status IN ('PENDING', 'APPROVED');
CREATE INDEX booking_cancellations_latest ON booking_cancellations(booking_id, requested_at DESC, id);
CREATE INDEX booking_cancellations_queue ON booking_cancellations(requested_at, id)
  WHERE status = 'PENDING';
