const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
test('independently built consumers accept v1 messages and reject incompatible required fields', () => {
  const message = {
messageId: randomUUID(), producer: 'booking', type: 'HoldRoom.v1', schemaVersion: 1,
    correlationId: randomUUID(), occurredAt: '2026-11-19T10:00:00Z', deadline: '2026-11-19T10:00:15Z', operationKey: 'hold:' + randomUUID(),
    payload: { bookingId: randomUUID(), reservationId: randomUUID(), ownerId: randomUUID(), roomId: randomUUID(), quoteId: randomUUID() }
};
  for (const service of ['inventory', 'booking', 'payment']) {
    const { decode, routeFor } = require('../../apps/' + service + '/dist/contracts/events/messages');
    assert.deepEqual(decode({ ...message, optionalFutureField: true, payload: { ...message.payload, extra: true } }, 'inventory').payload, message.payload, service);
    assert.throws(() => decode({ ...message, schemaVersion: 2 }, 'inventory'), service);
    assert.throws(() => decode({ ...message, deadline: undefined }, 'inventory'), service);
    assert.equal(routeFor(message.type).key, 'inventory.HoldRoom.v1', service);
  }
});
