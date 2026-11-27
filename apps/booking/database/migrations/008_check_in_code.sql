ALTER TABLE bookings ADD COLUMN check_in_code text
  CHECK (check_in_code ~ '^[2-9A-HJ-NP-Z]{7}$');

ALTER TABLE bookings ALTER COLUMN check_in_code
  SET DEFAULT translate(upper(left(gen_random_uuid()::text, 7)), '01', 'GH');

UPDATE bookings SET check_in_code = DEFAULT
WHERE checked_in_at IS NULL AND state NOT IN ('CANCELLED', 'FAILED');
