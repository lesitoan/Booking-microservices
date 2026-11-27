CREATE TABLE account_booking_gates (
  owner_id uuid PRIMARY KEY,
  version integer NOT NULL CHECK (version > 0),
  blocked boolean NOT NULL,
  blocking_booking_id uuid REFERENCES bookings(id),
  blocking_state text,
  CHECK ((blocking_booking_id IS NULL) = (blocking_state IS NULL)),
  CHECK (NOT blocked OR blocking_booking_id IS NULL)
);
