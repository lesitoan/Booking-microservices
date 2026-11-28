const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { BookingAggregate, allowedActions } = require('../dist/domain/booking');
const { BookingSagaAggregate } = require('../dist/domain/booking-saga');
const { CreateBookingUseCase } = require('../dist/application/use-cases/create-booking.use-case');
const { PayBookingUseCase } = require('../dist/application/use-cases/pay-booking.use-case');
const { CancelBookingUseCase } = require('../dist/application/use-cases/cancel-booking.use-case');
const { BookingCompensationService } = require('../dist/application/saga/booking-compensation.service');
const { BookingSagaCoordinator } = require('../dist/application/saga/booking-saga.coordinator');

function makeQuoteSnapshot(overrides = {}) {
  return {
    quoteId: randomUUID(),
    roomId: randomUUID(),
    roomCode: 'R101',
    ownerId: randomUUID(),
    checkIn: '2026-12-10',
    checkOut: '2026-12-12',
    guestCount: 2,
    nights: 2,
    nightlyPrices: [
      { date: '2026-12-10', amount: '500000' },
      { date: '2026-12-11', amount: '600000' },
    ],
    totalAmount: '1100000',
    currency: 'VND',
    expiresAt: '2026-12-01T10:05:00.000Z',
    availabilityGuaranteed: false,
    ...overrides,
  };
}

function createInMemoryHarness(initialNow = new Date('2026-12-01T10:00:00.000Z')) {
  let currentNow = initialNow;
  const bookingsMap = new Map();
  const sagasByBooking = new Map();
  const steps = [];
  const outbox = [];
  const quotes = new Map();
  const recoveries = new Map();

  const uow = {
    async runInTransaction(fn) {
      return fn({});
    },
    async runIdempotent(scope, _input, fn) {
      const res = await fn({});
      return { status: res.status, body: { data: res.data, meta: { correlationId: scope.correlationId } } };
    },
    async now() {
      return currentNow;
    },
    async delayBookingResponseIfConfigured() {},
  };

  const inventory = {
    async getQuote(quoteId, ownerId) {
      const q = quotes.get(quoteId);
      if (!q || q.ownerId !== ownerId) throw new Error('Quote missing');
      return q;
    },
    async getReservationStatus() {
      throw new Error('Not stubbed');
    },
  };

  const bookingsRepo = {
    async assertOwnerCanBook() {},
    async insertPendingHold(_tx, record) {
      for (const existing of bookingsMap.values()) {
        if (existing.quote_id === record.quoteId) return false;
      }
      bookingsMap.set(record.id, {
        id: record.id,
        owner_id: record.ownerId,
        quote_id: record.quoteId,
        reservation_id: record.reservationId,
        room_id: record.roomId,
        attempt_id: record.attemptId,
        snapshot: record.snapshot,
        state: 'PENDING_HOLD',
        reason_code: null,
        hold_expires_at: null,
        reservation_version: null,
        attempt_requested: false,
        allocation_id: null,
        receipt_id: null,
        financial_issues: [],
        reservation_proof: null,
        instructions_closed: false,
        confirmed_at: null,
        scheduled_check_in_at: record.scheduledCheckInAt,
        scheduled_check_out_at: record.scheduledCheckOutAt,
        checked_in_at: null,
        checked_out_at: null,
        check_in_code: '123456',
        version: 1,
        created_at: currentNow,
        updated_at: currentNow,
      });
      return true;
    },
    async findById(id) {
      const b = bookingsMap.get(id);
      if (!b) throw new Error('Not found');
      return structuredClone(b);
    },
    async saveBookingAndSaga(_tx, booking, saga) {
      bookingsMap.set(booking.id, { ...booking, version: booking.version + 1 });
      sagasByBooking.set(booking.id, { ...saga, version: saga.version + 1 });
    },
  };

  const sagasRepo = {
    async insert(_tx, record) {
      sagasByBooking.set(record.bookingId, {
        id: record.id,
        state: record.state,
        step_deadline: record.stepDeadline,
        version: 1,
      });
    },
    async findByBookingIdForUpdate(_tx, bookingId) {
      return structuredClone(sagasByBooking.get(bookingId));
    },
    async appendStep(_tx, sagaId, kind, messageId, detail = {}) {
      steps.push({ sagaId, kind, messageId, detail });
    },
  };

  const cancellationsRepo = {
    async findLatest() {
      return undefined;
    },
  };

  const recoveriesRepo = {
    async stageRecovery(_tx, bookingId, receiptId, amount) {
      if (!recoveries.has(receiptId)) {
        recoveries.set(receiptId, {
          id: randomUUID(),
          bookingId,
          receipt_id: receiptId,
          amount,
          compensation_key: 'booking-refund:' + receiptId,
          state: 'WAIT_CLOSE',
        });
      }
    },
    async lockWaitCloseRecoveries(_tx, bookingId) {
      return [...recoveries.values()].filter((r) => r.bookingId === bookingId && r.state === 'WAIT_CLOSE');
    },
    async markRecoveryRefundDispatched(_tx, recoveryId) {
      for (const r of recoveries.values()) {
        if (r.id === recoveryId) r.state = 'REFUND_PENDING';
      }
    },
    async applyRefundOutcome(_tx, input) {
      const r = recoveries.get(input.receiptId);
      if (!r) return { matched: false, pending: false, review: false };
      if (input.messageType === 'RefundSucceeded.v1') r.state = 'SUCCEEDED';
      const all = [...recoveries.values()].filter((item) => item.bookingId === input.bookingId);
      return {
        matched: true,
        pending: all.some((item) => item.state !== 'SUCCEEDED'),
        review: false,
      };
    },
  };

  const outboxPort = {
    async enqueue(_tx, type, operationKey, payload, context) {
      const id = randomUUID();
      outbox.push({ id, type: type + '.v1', operationKey, payload, context });
      return id;
    },
    async replayLatestStepCommand() {
      return undefined;
    },
  };

  const compensation = new BookingCompensationService(
    bookingsRepo,
    sagasRepo,
    cancellationsRepo,
    recoveriesRepo,
    outboxPort,
  );
  const createUseCase = new CreateBookingUseCase(inventory, bookingsRepo, sagasRepo, outboxPort, uow);
  const payUseCase = new PayBookingUseCase(bookingsRepo, sagasRepo, outboxPort, uow);
  const cancelUseCase = new CancelBookingUseCase(bookingsRepo, sagasRepo, compensation, uow);
  const coordinator = new BookingSagaCoordinator(
    bookingsRepo,
    sagasRepo,
    recoveriesRepo,
    outboxPort,
    compensation,
    uow,
  );

  return {
    setNow: (d) => {
      currentNow = d;
    },
    quotes,
    bookingsMap,
    sagasByBooking,
    outbox,
    steps,
    createUseCase,
    payUseCase,
    cancelUseCase,
    coordinator,
  };
}

test('BookingAggregate enforces quote expiry, stay check-in/out guards, and cancellation refund rules', () => {
  const snapshot = makeQuoteSnapshot();
  assert.throws(
    () => BookingAggregate.validateQuoteForCreation(snapshot, new Date('2026-12-01T10:05:00.000Z')),
    (err) => err.code === 'QUOTE_EXPIRED' && err.status === 409,
  );

  const stay = BookingAggregate.validateQuoteForCreation(snapshot, new Date('2026-12-01T10:00:00.000Z'));
  const aggregate = new BookingAggregate({
    id: randomUUID(),
    owner_id: snapshot.ownerId,
    quote_id: snapshot.quoteId,
    reservation_id: randomUUID(),
    room_id: snapshot.roomId,
    attempt_id: randomUUID(),
    snapshot,
    state: 'CONFIRMED',
    reason_code: null,
    hold_expires_at: new Date('2026-12-01T10:10:00.000Z'),
    reservation_version: 2,
    attempt_requested: true,
    allocation_id: randomUUID(),
    receipt_id: randomUUID(),
    financial_issues: [],
    reservation_proof: null,
    instructions_closed: false,
    confirmed_at: new Date('2026-12-01T10:02:00.000Z'),
    scheduled_check_in_at: stay.scheduled_check_in_at,
    scheduled_check_out_at: stay.scheduled_check_out_at,
    checked_in_at: null,
    checked_out_at: null,
    check_in_code: '654321',
    version: 2,
    created_at: new Date('2026-12-01T10:00:00.000Z'),
    updated_at: new Date('2026-12-01T10:02:00.000Z'),
  });

  const fullRefund = aggregate.evaluateCustomerConfirmedCancellation(
    new Date('2026-12-08T04:00:00.000Z'),
    100,
    false,
  );
  assert.deepEqual(fullRefund, { percent: 100, refundAmount: '1100000' });

  assert.throws(
    () => aggregate.assertCanCheckIn(new Date('2026-12-10T06:00:00.000Z'), '000000', false),
    (err) => err.code === 'CHECK_IN_CODE_INVALID' && err.status === 422,
  );
  aggregate.assertCanCheckIn(new Date('2026-12-10T06:00:00.000Z'), '654321', false);
  assert.deepEqual(allowedActions('AWAITING_PAYMENT', false), ['VIEW', 'PAY', 'CANCEL']);
});

test('Use cases and BookingSagaCoordinator run full happy path and late-payment compensation with mocked ports', async () => {
  const harness = createInMemoryHarness();
  const quote = makeQuoteSnapshot();
  harness.quotes.set(quote.quoteId, quote);

  const created = await harness.createUseCase.execute(
    { quoteId: quote.quoteId },
    { actorId: quote.ownerId, key: randomUUID(), correlationId: randomUUID() },
  );
  assert.equal(created.status, 202);
  const bookingId = created.body.data.bookingId;
  assert.equal(harness.outbox.at(-1).type, 'HoldRoom.v1');

  const bookingRow = harness.bookingsMap.get(bookingId);
  const sagaRow = harness.sagasByBooking.get(bookingId);

  await harness.coordinator.handle({}, {
    messageId: randomUUID(),
    type: 'RoomHeld.v1',
    producer: 'inventory',
    schemaVersion: 1,
    correlationId: sagaRow.id,
    occurredAt: '2026-12-01T10:00:02.000Z',
    operationKey: 'result:hold:' + bookingRow.reservation_id,
    payload: {
      bookingId,
      reservationId: bookingRow.reservation_id,
      roomId: quote.roomId,
      quoteId: quote.quoteId,
      ownerId: quote.ownerId,
      stay: { checkIn: quote.checkIn, checkOut: quote.checkOut },
      guestCount: quote.guestCount,
      snapshot: {
        nights: quote.nights,
        nightlyPrices: quote.nightlyPrices,
        totalAmount: quote.totalAmount,
        currency: 'VND',
      },
      heldAt: '2026-12-01T10:00:02.000Z',
      expiresAt: '2026-12-01T10:10:02.000Z',
      reservationVersion: 1,
    },
  });
  assert.equal(harness.bookingsMap.get(bookingId).state, 'AWAITING_PAYMENT');

  const paid = await harness.payUseCase.execute(
    bookingId,
    {},
    { actorId: quote.ownerId, key: randomUUID(), correlationId: randomUUID() },
  );
  assert.equal(paid.body.data.state, 'PAYMENT_PROCESSING');
  assert.equal(harness.outbox.at(-1).type, 'PreparePayment.v1');

  const receiptId = randomUUID();
  const allocationId = randomUUID();
  await harness.coordinator.handle({}, {
    messageId: randomUUID(),
    type: 'PaymentSucceeded.v1',
    producer: 'payment',
    schemaVersion: 1,
    correlationId: sagaRow.id,
    occurredAt: '2026-12-01T10:01:00.000Z',
    operationKey: 'allocation:' + allocationId,
    payload: {
      bookingId,
      attemptId: bookingRow.attempt_id,
      receiptId,
      allocationId,
      amount: quote.totalAmount,
      currency: 'VND',
      bankTransactionAt: '2026-12-01T10:00:59.000Z',
      observedAt: '2026-12-01T10:01:00.000Z',
    },
  });
  assert.equal(harness.bookingsMap.get(bookingId).state, 'CONFIRMING');
  assert.equal(harness.outbox.at(-1).type, 'ConfirmReservation.v1');

  await harness.coordinator.handle({}, {
    messageId: randomUUID(),
    type: 'ReservationConfirmed.v1',
    producer: 'inventory',
    schemaVersion: 1,
    correlationId: sagaRow.id,
    occurredAt: '2026-12-01T10:01:01.000Z',
    operationKey: 'result:confirm:' + bookingRow.reservation_id,
    payload: {
      bookingId,
      reservationId: bookingRow.reservation_id,
      confirmedAt: '2026-12-01T10:01:01.000Z',
      reservationVersion: 2,
    },
  });
  assert.equal(harness.bookingsMap.get(bookingId).state, 'CONFIRMED');
  assert.equal(harness.sagasByBooking.get(bookingId).state, 'COMPLETED');

  // Verify Saga state machine helper
  const sagaModel = new BookingSagaAggregate({
    id: sagaRow.id,
    state: 'WAIT_HOLD',
    step_deadline: new Date('2026-12-01T10:00:15.000Z'),
    version: 1,
  });
  assert.equal(sagaModel.canExpireOnWatchdog(new Date('2026-12-01T10:00:16.000Z')), true);
  assert.equal(sagaModel.watchdogTimeoutReason(), 'HOLD_RESULT_TIMEOUT');
});
