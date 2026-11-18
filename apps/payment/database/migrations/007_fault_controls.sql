ALTER TABLE test_runtime_faults DROP CONSTRAINT test_runtime_faults_point_check;
ALTER TABLE test_runtime_faults ADD CHECK (point IN (
  'AFTER_PUBLISH_CONFIRM','AFTER_CONSUMER_COMMIT','PAUSE_OUTBOX','BEFORE_CONSUMER_COMMIT',
  'AFTER_HTTP_COMMIT','PAUSE_EXPIRY'
));
ALTER TABLE test_runtime_faults ADD COLUMN remaining integer NOT NULL DEFAULT 1 CHECK (remaining BETWEEN 0 AND 4);
UPDATE test_runtime_faults SET remaining=0 WHERE fired_at IS NOT NULL;
