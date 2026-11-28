import { check } from 'k6';
import { SharedArray } from 'k6/data';
import exec from 'k6/execution';
import http from 'k6/http';

const customers = new SharedArray('Round quotes and tokens', () => JSON.parse(open(__ENV.QAS1_INPUT)));
const origin = __ENV.QAS1_ORIGIN;
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) {
  throw new Error('QAS-1 requires the local test Edge origin.');
}

export const options = {
  scenarios: {
    holdRace: {
      executor: 'per-vu-iterations',
      vus: customers.length,
      iterations: 1,
      maxDuration: '20s',
    },
  },
  thresholds: {
    checks: ['rate==1'],
    iterations: ['count==' + customers.length],
  },
};

http.setResponseCallback(http.expectedStatuses(202));

export default function () {
  const customer = customers[exec.vu.idInTest - 1];
  const sentAt = Date.now();
  const response = http.post(
    origin + '/api/v1/bookings',
    JSON.stringify({ quoteId: customer.quoteId }),
    {
      headers: {
        Authorization: 'Bearer ' + customer.token,
        'Content-Type': 'application/json',
        'Idempotency-Key': customer.key,
      },
      timeout: '10s',
    },
  );
  let body;
  try {
    body = response.json();
  } catch {
    body = {};
  }
  const bookingId = body?.data?.bookingId ?? null;
  check(response, { 'Booking accepted with bookingId': (result) => result.status === 202 && Boolean(bookingId) });
  console.log('QAS1 ' + JSON.stringify({
    customerId: customer.id,
    quoteId: customer.quoteId,
    bookingId,
    status: response.status,
    errorCode: body?.error?.code ?? null,
    sentAt,
    httpMs: response.timings.duration,
  }));
}
