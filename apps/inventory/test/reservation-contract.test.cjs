const assert = require('node:assert/strict');
const { test } = require('node:test');
const { HandleReservationCommandUseCase } = require('../dist/application/use-cases/handle-reservation-command.use-case');

const heldAt = new Date('2026-11-28T04:00:00Z');
const expiresAt = new Date('2026-11-28T04:10:00Z');
const intent = { booking_id: 'booking', room_id: 'room', quote_id: 'quote', version: 2 };
const hold = { state: 'HELD', check_in: '2026-12-01', check_out: '2026-12-03',
  held_at: heldAt, expires_at: expiresAt, confirmed_at: null };

test('internal reservation view preserves the stay dates, timestamps, and null reservation', async () => {
  for (const current of [null, hold, { ...hold, state: 'CONFIRMED', confirmed_at: heldAt }]) {
    const repository = {
      findIntent: async () => ({ ...intent, state: current?.state ?? 'CLOSED' }),
      findReservation: async () => current,
    };
    const uow = { runInTransaction: work => work({}), now: async () => heldAt };
    const useCase = new HandleReservationCommandUseCase(repository, {}, uow);
    assert.deepEqual(await useCase.readReservationStatus('reservation'), {
      reservationId: 'reservation', bookingId: 'booking', roomId: 'room',
      intentStatus: current?.state ?? 'CLOSED', version: 2, observedAt: heldAt.toISOString(),
      reservation: current ? {
        state: current.state, checkIn: '2026-12-01', checkOut: '2026-12-03',
        heldAt: heldAt.toISOString(), expiresAt: expiresAt.toISOString(),
        confirmedAt: current.confirmed_at?.toISOString() ?? null,
      } : null,
    });
  }
});

test('replaying confirmation after its deadline reuses the confirmation without reading the quote', async () => {
  const current = { ...hold, state: 'CONFIRMED', confirmed_at: heldAt };
  const repository = {
    lockRoomContext: async () => {}, closeExpiredHolds: async () => {},
    findIntent: async () => intent, findReservation: async () => current,
    findQuoteTotalAmount: () => assert.fail('A confirmed reservation must not reread the quote'),
  };
  const outbox = { replyResult: async (_tx, _message, type, payload) => ({ type, payload }) };
  const uow = { now: async () => expiresAt };
  const useCase = new HandleReservationCommandUseCase(repository, outbox, uow);
  const result = await useCase.handle({}, {
    type: 'ConfirmReservation.v1', deadline: heldAt.toISOString(),
    payload: { roomId: 'room', bookingId: 'booking', reservationId: 'reservation', amount: '500000' },
  });
  assert.deepEqual(result, [{ type: 'ReservationConfirmed', payload: {
    bookingId: 'booking', reservationId: 'reservation', confirmedAt: heldAt.toISOString(), reservationVersion: 2,
  } }]);
});
