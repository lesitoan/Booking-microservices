CREATE TABLE test_runtime_faults (
  point text NOT NULL CHECK (point IN ('AFTER_PUBLISH_CONFIRM','AFTER_CONSUMER_COMMIT')),
  message_type text NOT NULL,
  booking_id uuid NOT NULL,
  fired_at timestamptz,
  PRIMARY KEY(point,message_type,booking_id)
);
