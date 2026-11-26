const assert = require('node:assert/strict');
const { test } = require('node:test');
const { scheduledStay, customerRefundPercent, cancellationRefundAmount } = require('../dist/domain/stay');

test('Vietnam arrival and departure times and cancellation thresholds', () => {
  const stay = scheduledStay('2026-12-24', '2026-12-26');
  assert.equal(stay.scheduled_check_in_at.toISOString(), '2026-12-24T05:00:00.000Z');
  assert.equal(stay.scheduled_check_out_at.toISOString(), '2026-12-26T03:00:00.000Z');
  const checkIn = stay.scheduled_check_in_at;
  const hoursBefore = (hours, later = 0) => new Date(+checkIn - hours * 3600000 + later);
  for (const [time, percent] of [
    [hoursBefore(60), 100], [hoursBefore(48), 100], [hoursBefore(48, 1), 80],
    [hoursBefore(24), 80], [hoursBefore(24, 1), null], [checkIn, null],
  ]) {
    assert.equal(customerRefundPercent(checkIn, time), percent);
  }
  assert.equal(cancellationRefundAmount('100000', 80), '80000');
  assert.equal(cancellationRefundAmount('100002', 80), '80002');
  assert.equal(cancellationRefundAmount('100000', 0), '0');
});
