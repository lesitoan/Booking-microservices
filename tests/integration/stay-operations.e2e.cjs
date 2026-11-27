const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setTimeout: wait } = require('node:timers/promises');
const { test } = require('node:test');
const { Pool } = require('../../apps/booking/node_modules/pg');

function dayAfter(days) {
  const local = new Date(Date.now() + (7 + 24 * days) * 3600000);
  return local.toISOString().slice(0, 10);
}

test('Confirmed stay operations through Gateway and local payment adapter', { timeout: 180000 }, async () => {
  assert.equal(process.env.APP_PROFILE, 'test');
  const gateway = new URL(process.env.STAY_TEST_GATEWAY);
  const provider = new URL(process.env.STAY_TEST_PAYMENT);
  const bookingDb = new URL(process.env.BOOKING_DATABASE_URL);
  const paymentDb = new URL(process.env.PAYMENT_DATABASE_URL);
  for (const url of [gateway, provider, bookingDb, paymentDb]) {
    assert.ok(['localhost', '127.0.0.1'].includes(url.hostname), 'This test changes only loopback fixtures.');
  }
  const books = new Pool({ connectionString: bookingDb.href });
  const money = new Pool({ connectionString: paymentDb.href });
  const key = process.env.TEST_WEBHOOK_KEY;
  assert.ok(key);
  const api = '/api/v1';
  const password = randomUUID();
  let sequence = Date.now() * 1000;
  const checkIn = dayAfter(6);
  const checkOut = dayAfter(8);

  async function request(method, path, token, body, idempotency = randomUUID(), base = gateway) {
    const response = await fetch(new URL(path, base), {
      method,
      headers: {
        ...(token ? { Authorization: token } : {}),
        ...(method === 'POST' ? { 'Idempotency-Key': idempotency, 'Content-Type': 'application/json' } : {}),
      },
      ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : {}),
      signal: AbortSignal.timeout(10000),
    });
    return { status: response.status, body: await response.json() };
  }

  function data(reply, status) {
    assert.equal(reply.status, status, JSON.stringify(reply.body.error));
    return reply.body.data;
  }

  async function until(read, predicate) {
    for (let i = 0; i < 80; i++) {
      const value = await read();
      if (predicate(value)) return value;
      await wait(350);
    }
    assert.fail('The expected lifecycle transition did not arrive.');
  }

  async function login(account) {
    const session = data(await request('POST', api + '/auth/login', null, account), 200);
    return 'Bearer ' + session.accessToken;
  }

  async function customerLogin() {
    const email = randomUUID() + '@example.test';
    data(await request('POST', api + '/auth/register', null, {
      email, password, displayName: 'Khach kiem thu',
    }), 201);
    return login({ email, password });
  }

  async function book(admin, customer, paid = true, refundOutcome) {
    const room = data(await request('POST', api + '/admin/rooms', admin, {
      code: 'STAY-' + randomUUID().slice(0, 10), capacity: 2, basePrice: '50000',
    }), 201);
    const form = { roomId: room.id, checkIn, checkOut, guestCount: 1 };
    const quote = () => request('POST', api + '/quotes', customer, form);
    const { quoteId } = data(await quote(), 201);
    const { bookingId, statusUrl } = data(await request('POST', api + '/bookings', customer, { quoteId }), 202);
    const detail = async (token = customer) => data(await request('GET', statusUrl, token), 200);
    const hold = await until(detail, (booking) => booking.state === 'AWAITING_PAYMENT');
    assert.equal(hold.snapshot.roomCode, room.code);
    assert.equal(hold.stay.checkInCode, null);
    assert.equal(hold.scheduledCheckInAt, checkIn + 'T05:00:00.000Z');
    assert.equal(hold.scheduledCheckOutAt, checkOut + 'T03:00:00.000Z');
    if (paid) {
      const payment = data(await request('POST', statusUrl + '/pay', customer), 202);
      const attempt = await until(async () => {
        const reply = await request('GET', payment.statusUrl, customer);
        return reply.status === 200 ? reply.body.data : null;
      }, (attempt) => !!attempt?.instruction);
      const instruction = attempt.instruction;
      const transactionDate = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
      const transfer = {
        id: ++sequence, gateway: 'Test Bank', transactionDate, accountNumber: '9999999999',
        transferType: 'in', transferAmount: Number(instruction.amount), code: instruction.paymentCode,
        content: instruction.paymentCode, referenceCode: randomUUID(),
      };
      data(await request('POST', '/test/v1/payment/transactions', 'Apikey ' + key, {
        fixtureId: randomUUID(), transfer, ...(refundOutcome ? { refundOutcome } : {}),
      }, randomUUID(), provider), 201);
      const webhook = await request('POST', '/webhooks/sepay', 'Apikey ' + key, transfer);
      assert.ok(webhook.status === 200 || webhook.status === 201);
      assert.equal(webhook.body.success, true);
      await until(detail, (booking) => booking.state === 'CONFIRMED');
    }
    return { id: bookingId, statusUrl, quote, detail, adminPath: api + '/admin/bookings/' + bookingId };
  }

  async function moveArrival(booking, hoursFromNow) {
    await books.query(
      "UPDATE bookings SET scheduled_check_in_at=clock_timestamp()+$2*interval '1 hour' WHERE id=$1",
      [booking.id, hoursFromNow],
    );
  }

  const requestCancellation = (booking, customer, nonce, expectedRefundPercent = 100) =>
    request('POST', booking.statusUrl + '/cancellations', customer, { expectedRefundPercent }, nonce);
  const decide = (booking, admin, id, body, nonce) =>
    request('POST', booking.adminPath + '/cancellations/' + id + '/decision', admin, body, nonce);
  const refundRows = (booking) => money.query(
    'SELECT state, amount::text FROM payment_refunds WHERE booking_id=$1', [booking.id],
  );

  try {
    const admin = await login({ email: process.env.STAY_TEST_ADMIN_EMAIL, password: process.env.STAY_TEST_ADMIN_PASSWORD });
    const customer = await customerLogin();
    const other = await customerLogin();

    const partial = await book(admin, customer);
    const otherRoom = await book(admin, customer);
    await moveArrival(partial, 30);
    const preview = (await partial.detail()).stay.customerRefund;
    assert.deepEqual(preview, { amount: '80000', percent: 80 });
    assert.equal((await requestCancellation(partial, other)).status, 404);
    assert.equal((await requestCancellation(partial, customer)).body.error.code, 'CANCELLATION_TERMS_CHANGED');
    const requestId = randomUUID();
    const cancellation = data(await requestCancellation(partial, customer, requestId, 80), 200);
    assert.deepEqual(data(await requestCancellation(partial, customer, requestId, 80), 200), cancellation);
    assert.equal((await requestCancellation(partial, customer)).body.error.code, 'CANCELLATION_PENDING');
    assert.equal((await partial.quote()).status, 409);
    const waiting = data(await request('GET', api + '/admin/bookings?view=CANCELLATION_REQUESTS', admin), 200);
    assert.ok(waiting.some((booking) => booking.bookingId === partial.id));
    assert.equal((await request('GET', api + '/admin/bookings?view=CANCELLATION_REQUESTS', customer)).status, 403);
    await moveArrival(partial, 15);
    const reviewKey = randomUUID();
    assert.equal((await decide(partial, admin, cancellation.cancellationId, { decision: 'APPROVE' }, reviewKey)).status, 200);
    assert.equal((await decide(partial, admin, cancellation.cancellationId, { decision: 'APPROVE' }, reviewKey)).status, 200);
    const cancelled = await until(partial.detail, (booking) => booking.stay.cancellation?.refundState === 'SUCCEEDED');
    assert.equal(cancelled.state, 'CANCELLED');
    assert.equal(cancelled.stay.cancellation.refundAmount, '80000');
    assert.deepEqual((await refundRows(partial)).rows, [{ state: 'SUCCEEDED', amount: '80000' }]);
    assert.equal((await partial.quote()).status, 201);
    assert.equal((await otherRoom.detail()).state, 'CONFIRMED');

    const rejected = data(await requestCancellation(otherRoom, customer), 200);
    data(await decide(otherRoom, admin, rejected.cancellationId, { decision: 'REJECT', reason: 'Ly do kiem thu' }), 200);
    const stillConfirmed = await otherRoom.detail();
    assert.equal(stillConfirmed.state, 'CONFIRMED');
    assert.equal(stillConfirmed.stay.cancellation.status, 'REJECTED');
    assert.equal((await otherRoom.quote()).status, 409);
    const newRequest = data(await requestCancellation(otherRoom, customer), 200);
    assert.notEqual(newRequest.cancellationId, rejected.cancellationId);
    data(await decide(otherRoom, admin, newRequest.cancellationId, { decision: 'APPROVE' }), 200);
    await until(otherRoom.detail, (booking) => booking.stay.cancellation?.refundState === 'SUCCEEDED');
    assert.deepEqual((await refundRows(otherRoom)).rows, [{ state: 'SUCCEEDED', amount: '100000' }]);

    const noRefund = await book(admin, customer);
    await moveArrival(noRefund, 15);
    assert.equal((await requestCancellation(noRefund, customer)).body.error.code, 'CANCELLATION_WINDOW_CLOSED');
    assert.equal((await request('POST', noRefund.adminPath + '/cancel', customer, { refundPercent: 0, reason: 'Test' })).status, 403);
    data(await request('POST', noRefund.adminPath + '/cancel', admin, { refundPercent: 0, reason: 'No show test' }), 200);
    await until(noRefund.detail, (booking) => booking.state === 'CANCELLED');
    assert.equal((await noRefund.quote()).status, 201);
    assert.equal((await refundRows(noRefund)).rowCount, 0);

    const refundFailure = await book(admin, customer, true, 'rejected');
    data(await request('POST', refundFailure.adminPath + '/cancel', admin, {
      refundPercent: 100, reason: 'Refund failure test',
    }), 200);
    const failed = await until(refundFailure.detail, (booking) => booking.stay.cancellation?.refundState === 'REQUIRES_ATTENTION');
    assert.equal(failed.state, 'CANCELLED');
    assert.equal((await refundFailure.quote()).status, 201);

    const stay = await book(admin, customer);
    const code = (await stay.detail()).stay.checkInCode;
    assert.match(code, /^[2-9A-HJ-NP-Z]{7}$/);
    assert.equal((await stay.detail(admin)).stay.checkInCode, null);
    assert.equal((await request('POST', stay.adminPath + '/check-out', admin)).status, 409);
    assert.equal((await request('POST', stay.adminPath + '/check-in', admin, { code })).status, 409);
    await moveArrival(stay, -1);
    assert.equal((await request('POST', stay.adminPath + '/check-in', admin)).status, 422);
    const wrongCode = code === 'AAAAAAA' ? 'BBBBBBB' : 'AAAAAAA';
    const invalidCheckIn = await request('POST', stay.adminPath + '/check-in', admin, { code: wrongCode });
    assert.equal(invalidCheckIn.status, 422);
    assert.equal(invalidCheckIn.body.error.code, 'CHECK_IN_CODE_INVALID');
    assert.equal((await stay.detail()).checkedInAt, null);
    data(await request('POST', stay.adminPath + '/check-in', admin, { code }), 200);
    const checkedIn = await stay.detail();
    assert.ok(checkedIn.checkedInAt);
    assert.equal(checkedIn.stay.checkInCode, null);
    assert.equal((await request('POST', stay.adminPath + '/cancel', admin, { refundPercent: 100, reason: 'Test' })).status, 409);
    const inHouse = data(await request('GET', api + '/admin/bookings?view=IN_HOUSE', admin), 200);
    assert.ok(inHouse.some((booking) => booking.bookingId === stay.id));
    data(await request('POST', stay.adminPath + '/check-out', admin), 200);
    assert.ok((await stay.detail()).checkedOutAt);
    assert.equal((await request('POST', stay.adminPath + '/check-out', admin)).status, 409);

    const race = await book(admin, customer);
    const raceCode = (await race.detail()).stay.checkInCode;
    await moveArrival(race, -1);
    const outcomes = await Promise.all([
      request('POST', race.adminPath + '/check-in', admin, { code: raceCode }),
      request('POST', race.adminPath + '/cancel', admin, { refundPercent: 0, reason: 'Race test' }),
    ]);
    assert.deepEqual(outcomes.map((value) => value.status).sort(), [200, 409]);

    const unpaid = await book(admin, customer, false);
    data(await request('POST', unpaid.statusUrl + '/cancel', customer), 202);
    await until(unpaid.detail, (booking) => booking.state === 'CANCELLED');
    assert.equal((await unpaid.quote()).status, 201);
  } finally {
    await Promise.all([books.end(), money.end()]);
  }
});
