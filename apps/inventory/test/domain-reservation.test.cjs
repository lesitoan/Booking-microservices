const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { ReservationAggregate } = require('../dist/domain/reservation');
const { QuotePricingPolicy, assertAdminDateRange } = require('../dist/domain/catalog');
const {
  HandleReservationCommandUseCase,
} = require('../dist/application/use-cases/handle-reservation-command.use-case');

test('QuotePricingPolicy calculates nightly override totals with BigInt and validates stay rules', () => {
  QuotePricingPolicy.validateStayAndRoom({
    checkIn: '2026-12-05',
    checkOut: '2026-12-08',
    today: '2026-12-01',
    acceptingBookings: true,
    roomActive: true,
    guestCount: 2,
    roomCapacity: 4,
  });

  const quote = QuotePricingPolicy.buildQuote({
    quoteId: randomUUID(),
    roomId: randomUUID(),
    roomCode: 'DELUXE-01',
    basePrice: '800000',
    checkIn: '2026-12-05',
    checkOut: '2026-12-08',
    guestCount: 2,
    overrides: [{ date: '2026-12-06', amount: '1200000' }],
    now: new Date('2026-12-01T08:00:00.000Z'),
  });

  assert.equal(quote.nights, 3);
  assert.equal(quote.totalAmount, '2800000');
  assert.throws(
    () => assertAdminDateRange({ fromDate: '2026-01-01', toDate: '2026-06-01' }),
    (err) => err.code === 'INVALID_STAY' && err.status === 422,
  );
});

test('ReservationAggregate guards confirmed reservations from late release and enforces confirm deadlines', () => {
  const keys = { reservationId: randomUUID(), roomId: randomUUID(), bookingId: randomUUID() };
  const quoteId = randomUUID();
  const confirmedIntent = {
    id: keys.reservationId,
    room_id: keys.roomId,
    booking_id: keys.bookingId,
    quote_id: quoteId,
    state: 'CONFIRMED',
    version: 2,
    correlation_id: randomUUID(),
    updated_at: new Date('2026-12-01T10:02:00.000Z'),
  };
  const confirmedRow = {
    id: keys.reservationId,
    state: 'CONFIRMED',
    check_in: '2026-12-10',
    check_out: '2026-12-12',
    held_at: new Date('2026-12-01T10:00:00.000Z'),
    expires_at: new Date('2026-12-01T10:10:00.000Z'),
    confirmed_at: new Date('2026-12-01T10:02:00.000Z'),
    updated_at: new Date('2026-12-01T10:02:00.000Z'),
  };

  const releaseDecision = ReservationAggregate.evaluateRelease({
    previous: confirmedIntent,
    current: confirmedRow,
    keys: { ...keys, quoteId },
  });
  assert.deepEqual(releaseDecision, { outcome: 'REJECTED_CONFIRMED', version: 2 });

  const idempotentConfirm = ReservationAggregate.evaluateConfirm({
    previous: confirmedIntent,
    current: confirmedRow,
    keys,
    now: new Date('2026-12-01T10:15:00.000Z'),
    commandDeadline: new Date('2026-12-01T10:10:00.000Z'),
    quoteTotalAmount: '1000000',
    paidAmount: '1000000',
  });
  assert.equal(idempotentConfirm.outcome, 'IDEMPOTENT_CONFIRMED');
});

test('HandleReservationCommandUseCase maps exclusion conflict (savepoint 23P01) to RoomHoldRejected', async () => {
  const replies = [];
  const quoteId = randomUUID();
  const roomId = randomUUID();
  const ownerId = randomUUID();
  const useCase = new HandleReservationCommandUseCase(
    {
      async lockRoomContext() {
        return { acceptingBookings: true, roomActive: true, roomCapacity: 4 };
      },
      async findIntent() {
        return undefined;
      },
      async findQuoteForRoom() {
        return {
          ownerId,
          expiresAt: new Date('2026-12-01T10:05:00.000Z'),
          snapshot: {
            quoteId,
            roomId,
            checkIn: '2026-12-10',
            checkOut: '2026-12-12',
            guestCount: 2,
            nights: 2,
            nightlyPrices: [
              { date: '2026-12-10', amount: '500000' },
              { date: '2026-12-11', amount: '500000' },
            ],
            totalAmount: '1000000',
            currency: 'VND',
            expiresAt: '2026-12-01T10:05:00.000Z',
            availabilityGuaranteed: false,
          },
        };
      },
      async closeExpiredHolds() {},
      async hasPriorIntentForQuoteOrBooking() {
        return false;
      },
      async hasOverlappingActiveReservation() {
        return false;
      },
      async tryInsertHeldReservation() {
        return 'OVERLAP_CONFLICT';
      },
    },
    {
      async replyResult(_tx, _source, type, payload) {
        replies.push({ type, payload });
        return randomUUID();
      },
    },
    {
      async now() {
        return new Date('2026-12-01T10:00:00.000Z');
      },
    },
  );

  await useCase.handle({}, {
    messageId: randomUUID(),
    type: 'HoldRoom.v1',
    producer: 'booking',
    schemaVersion: 1,
    correlationId: randomUUID(),
    occurredAt: '2026-12-01T10:00:00.000Z',
    deadline: '2026-12-01T10:00:15.000Z',
    operationKey: 'hold:1',
    payload: {
      bookingId: randomUUID(),
      reservationId: randomUUID(),
      roomId,
      quoteId,
      ownerId,
    },
  });

  assert.equal(replies.length, 1);
  assert.equal(replies[0].type, 'RoomHoldRejected');
  assert.equal(replies[0].payload.reason, 'ROOM_UNAVAILABLE');
});
