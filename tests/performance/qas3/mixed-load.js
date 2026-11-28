import exec from 'k6/execution';
import http from 'k6/http';
import { sleep } from 'k6';

const input = JSON.parse(open(__ENV.QAS3_INPUT));
const { origin, config, customers, calendar } = input;
if (origin !== 'http://127.0.0.1:18080') throw Error('Expected the local QAS-3 Edge.');

const arrivals = { executor: 'constant-arrival-rate', rate: config.calendarRate, timeUnit: '1s',
  preAllocatedVUs: 30, maxVUs: 30, gracefulStop: '6s' };
export const options = {
  scenarios: {
    warmup: { ...arrivals, exec: 'warmup', duration: config.warmupSeconds + 's' },
    calendar: { ...arrivals, exec: 'readCalendar', startTime: config.warmupSeconds + 's',
      duration: config.calendarSeconds + 's' },
    booking: { executor: 'per-vu-iterations', exec: 'bookAndPay', vus: customers.length,
      iterations: 1, startTime: config.warmupSeconds + config.bookingStartDelaySeconds + 's', maxDuration: '50s' },
  },
};

function json(response) {
  try {
    return response.json();
  } catch {
    return {};
  }
}

function sampleCalendar(record) {
  const page = exec.scenario.iterationInTest % calendar.pages.length;
  const expected = calendar.pages[page];
  const startedAt = Date.now();
  const response = http.get(origin + expected.path, { timeout:'5s', tags:{ name:'public_calendar' } });
  const reply = json(response);
  const rooms = reply.data?.rooms;
  const correct = response.status === 200 && reply.meta?.total === calendar.total &&
    reply.meta.page === page + 1 && reply.meta.pageSize === config.calendarPageSize &&
    reply.data.fromDate === calendar.fromDate && reply.data.toDate === calendar.toDate &&
    Array.isArray(rooms) && rooms.length === expected.rooms.length &&
    rooms.every((room,index) => {
      const expectedRoom = expected.rooms[index];
      return room.roomId === expectedRoom.roomId && room.code === expectedRoom.code &&
        room.capacity === expectedRoom.capacity && Array.isArray(room.days) &&
        room.days.length === calendar.days.length &&
        room.days.every((day,i) => day.date === calendar.days[i] && day.status === expectedRoom.statuses[i]);
    });
  if (record) {
    console.log('QAS3_CALENDAR ' + JSON.stringify({
      page:page+1, startedAt, status:response.status, ms:response.timings.duration, correct,
    }));
  }
}

export function warmup() {
  if (exec.scenario.iterationInTest < config.warmupSeconds * config.calendarRate) sampleCalendar(false);
}

export function readCalendar() {
  // An arrival exactly at the end of the window can be scheduled by k6.
  if (exec.scenario.iterationInTest < config.calendarSeconds * config.calendarRate) sampleCalendar(true);
}

function post(path, body, headers, name) {
  const response = http.post(origin + path, JSON.stringify(body), {
    timeout:'5s', tags:{name}, headers:{'Content-Type':'application/json', ...headers},
  });
  return { status:response.status, ms:response.timings.duration, body:json(response) };
}

function waitFor(path, auth, expected, name) {
  const deadline = Date.now() + 12000;
  let last;
  while (Date.now() < deadline) {
    const response = http.get(origin + path, {headers:auth,timeout:'4s',tags:{name}});
    last = json(response).data;
    if (response.status === 200 && expected(last)) return last;
    if (response.status === 200 && ['FAILED','CANCELLED','MANUAL_REVIEW','REFUND_PENDING'].includes(last?.state))
      throw Error(name + ' ended in ' + last.state + ' ' + (last.reasonCode ?? ''));
    if (![0,200,404,502,503,504].includes(response.status))
      throw Error(name + ' returned ' + response.status);
    sleep(0.3);
  }
  throw Error(name + ' timed out at ' + (last?.state ?? 'no state'));
}

export function bookAndPay() {
  const user = customers[exec.scenario.iterationInTest];
  const auth = {Authorization:'Bearer ' + user.token};
  const sample = { customerId:user.customerId, roomId:user.roomId, quoteId:user.quoteId, startedAt:Date.now() };
  try {
    const created = post('/api/v1/bookings',{quoteId:user.quoteId},{...auth,'Idempotency-Key':user.bookingKey},'booking_create');
    sample.createStatus = created.status;
    sample.createMs = created.ms;
    sample.bookingId = created.body.data?.bookingId;
    if (created.status !== 202 || !sample.bookingId) throw Error('Create booking returned ' + created.status);
    const booking = '/api/v1/bookings/' + sample.bookingId;
    waitFor(booking,auth,state => state?.state === 'AWAITING_PAYMENT','wait_hold');

    const pay = post(booking+'/pay',{}, {...auth,'Idempotency-Key':user.paymentKey},'booking_pay');
    sample.payStatus = pay.status;
    sample.payMs = pay.ms;
    const attemptId = pay.body.data?.attemptId;
    if (pay.status !== 202 || !attemptId) throw Error('Prepare payment returned ' + pay.status);
    sample.attemptId = attemptId;
    const payment = waitFor('/api/v1/payments/'+attemptId,auth,state => Boolean(state?.instruction),'wait_payment');
    if (payment.environment !== 'test') throw Error('Expected the test payment adapter');

    const instruction = payment.instruction;
    const callback = post('/webhooks/sepay', {
      id:user.transferId, gateway:instruction.bankName, accountNumber:instruction.accountNumber,
      transactionDate:new Date(Date.now()+7*3600000).toISOString().slice(0,19).replace('T',' '),
      transferType:'in', transferAmount:Number(instruction.amount),
      code:instruction.paymentCode, content:instruction.paymentCode, referenceCode:user.transferReference,
    }, {Authorization:'Apikey '+input.webhookKey},'test_payment_callback');
    sample.webhookStatus = callback.status;
    sample.webhookAccepted = callback.status === 201 && callback.body.success === true;
    if (!sample.webhookAccepted) throw Error('Test payment was not allocated. HTTP ' + callback.status);

    const confirmed = waitFor(booking,auth,state => state?.state === 'CONFIRMED','wait_confirmation');
    sample.state = confirmed.state;
  } catch (error) {
    sample.failure = error.message;
  } finally {
    sample.finishedAt = Date.now();
    console.log('QAS3_BOOKING ' + JSON.stringify(sample));
  }
}
