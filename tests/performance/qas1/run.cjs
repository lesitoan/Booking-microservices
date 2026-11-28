const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { appendFileSync, mkdirSync, mkdtempSync, rmdirSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { createTestAdmin } = require('../../support/test-admin.cjs');
const testcase = require('./testcase.json');

const [mode, ...extra] = process.argv.slice(2);
const smoke = mode === '--smoke';
const config = smoke ? { ...testcase, customers: 5, rounds: 2 } : testcase;
const services = ['edge', 'gateway', 'identity', 'booking', 'inventory', 'postgres', 'rabbitmq'];
const runId = new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 8);
const output = resolve('test-results', 'qas1', runId);
const { compose, checkLocalStack, project } = require('../../support/local-stack.cjs');
const transientHttpStatuses = new Set([502, 503, 504]);
const summary = { runId, mode: smoke ? 'smoke' : 'acceptance', config, rounds: [], quotePreparation: [], passed: false };

function containers() {
  const running = Object.fromEntries(services.map((service) => [
    service,
    compose(['ps', '--status', 'running', '--quiet', service]).split(/\s+/).filter(Boolean).sort(),
  ]));
  for (const [service, ids] of Object.entries(running)) {
    if (service === 'inventory') assert.equal(ids.length, 2, 'QAS-1 requires two Inventory replicas');
    else assert.ok(ids.length >= 1, 'Missing container for ' + service);
  }
  const ids = Object.values(running).flat();
  const restarts = execFileSync('docker', ['inspect', '--format', '{{.Id}} {{.RestartCount}}', ...ids], {
    encoding: 'utf8',
    timeout: 30000,
  }).trim().split(/\r?\n/).sort();
  return { running, restarts };
}

function day(baseTime, offset) {
  const vietnam = baseTime + 7 * 3600000;
  return new Date(vietnam + offset * 86400000).toISOString().slice(0, 10);
}

function writeJson(file, data) {
  writeFileSync(join(output, file), JSON.stringify(data, null, 2) + '\n');
}

function httpClient(origin) {
  return async function request(path, { token, method = 'GET', body, key, timeoutMs = 8000 } = {}) {
    const response = await fetch(origin + '/api/v1' + path, {
      method,
      headers: {
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(body && { 'Content-Type': 'application/json' }),
        ...(key && { 'Idempotency-Key': key }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { status: response.status, body: await response.json().catch(() => ({})) };
  };
}

function expect(reply, status, operation) {
  const code = reply.body.error?.code;
  const correlationId = reply.body.correlationId;
  const details = [code, correlationId && 'correlationId=' + correlationId].filter(Boolean);
  assert.equal(reply.status, status, [operation, ...details].join(' '));
  return reply.body.data;
}

async function createCustomers(request, resources) {
  const customers = [];
  for (let first = 0; first < config.customers; first += 10) {
    const count = Math.min(10, config.customers - first);
    const batch = await Promise.all(Array.from({ length: count }, async () => {
      const email = 'qas1-' + randomUUID() + '@example.test';
      const password = randomUUID();
      const user = expect(await request('/auth/register', {
        method: 'POST', body: { email, password, displayName: 'QAS-1 Customer' },
      }), 201, 'Create customer');
      resources.customers.push({ id: user.id, email });
      writeJson('resources.json', resources);
      const session = expect(await request('/auth/login', {
        method: 'POST', body: { email, password },
      }), 200, 'Login customer');
      assert.ok(session.accessToken, 'Customer access token');
      return { id: user.id, token: session.accessToken };
    }));
    customers.push(...batch);
  }
  assert.equal(new Set(customers.map(({ id }) => id)).size, config.customers);
  return customers;
}

async function createRoundQuotes(request, customers, stay, preparation) {
  const quotes = [];

  for (let first = 0; first < customers.length; first += config.quoteBatchSize) {
    const customersInBatch = customers.slice(first, first + config.quoteBatchSize);
    const batch = await Promise.allSettled(customersInBatch.map(async (customer) => {
      let reply;
      for (let attempt = 1; attempt <= 3; attempt++) {
        reply = await request('/quotes', {
          method: 'POST', token: customer.token, body: stay,
        });
        if (!transientHttpStatuses.has(reply.status) || attempt === 3) break;
        preparation.retries.push({
          customerId: customer.id,
          status: reply.status,
          code: reply.body.error?.code,
          correlationId: reply.body.correlationId,
        });
        await delay(750 * attempt);
      }
      const quote = expect(reply, 201, 'Create quote');
      return { ...customer, quoteId: quote.quoteId, key: randomUUID() };
    }));
    const error = batch.find((entry) => entry.status === 'rejected');
    if (error) throw error.reason;
    quotes.push(...batch.map((entry) => entry.value));
    preparation.created = quotes.length;
  }
  return quotes;
}

function startRound(origin, inputFile, entries) {
  writeFileSync(inputFile, JSON.stringify(entries), { mode: 0o600 });
  try {
    const execution = spawnSync('k6', [
      'run', '--quiet', '--no-color', '--no-usage-report',
      '--log-output=stdout', '--log-format=raw', join(__dirname, 'hold-race.js'),
    ], {
      env: { ...process.env, QAS1_ORIGIN: origin, QAS1_INPUT: inputFile.replaceAll('\\', '/') },
      encoding: 'utf8',
      timeout: 30000,
      windowsHide: true,
    });
    if (execution.error) throw execution.error;
    const attempts = execution.stdout.split(/\r?\n/).filter((line) => line.startsWith('QAS1 '))
      .map((line) => JSON.parse(line.slice('QAS1 '.length)));
    return { exitCode: execution.status, attempts };
  } finally {
    rmSync(inputFile, { force: true });
  }
}

async function settle(request, quotes, attempts) {
  const tokens = new Map(quotes.map(({ id, token }) => [id, token]));
  const stopAt = Math.min(...attempts.map(({ sentAt }) => sentAt)) + config.maxWaitForHoldMs;
  let pending = attempts.filter(({ bookingId, status }) => bookingId && status === 202);
  while (pending.length && Date.now() < stopAt) {
    const next = [];
    for (let first = 0; first < pending.length && Date.now() < stopAt; first += config.pollBatchSize) {
      const reads = await Promise.all(pending.slice(first, first + config.pollBatchSize).map(async (attempt) => {
        const reply = await request('/bookings/' + attempt.bookingId, {
          token: tokens.get(attempt.customerId),
          timeoutMs: Math.max(1, Math.min(8000, stopAt - Date.now())),
        }).catch(() => ({ status: 0, body: {} }));

        attempt.pollStatus = reply.status;
        attempt.state = reply.body.data?.state ?? null;
        attempt.reasonCode = reply.body.data?.reasonCode ?? reply.body.error?.code ?? null;
        if (reply.status === 0 || transientHttpStatuses.has(reply.status)) {
          attempt.pollTransientErrors ??= [];
          attempt.pollTransientErrors.push({
            status: reply.status,
            code: reply.body.error?.code,
            correlationId: reply.body.correlationId,
          });
          return attempt;
        }
        return reply.status === 200 && attempt.state === 'PENDING_HOLD' ? attempt : null;
      }));
      next.push(...reads.filter(Boolean));
    }
    pending = next;
    if (pending.length && Date.now() < stopAt) await delay(config.pollIntervalMs);
  }
}

function readInventory(roomId, checkIn, checkOut) {
  const program = `
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.INVENTORY_DATABASE_URL });
const [roomId, checkIn, checkOut] = process.argv.slice(1);
async function run() {
  const exact = await pool.query(
    "SELECT r.id AS \\"reservationId\\", i.booking_id AS \\"bookingId\\", r.state " +
    "FROM reservations r JOIN reservation_intents i ON i.id = r.id " +
    "WHERE r.room_id=$1 AND r.check_in=$2 AND r.check_out=$3 " +
    "AND r.state IN ('HELD','CONFIRMED') ORDER BY r.id",
    [roomId, checkIn, checkOut],
  );
  const overlap = await pool.query(
    "SELECT count(*)::int AS count FROM reservations a JOIN reservations b " +
    "ON a.room_id=b.room_id AND a.id<b.id AND a.stay && b.stay " +
    "WHERE a.room_id=$1 AND a.state IN ('HELD','CONFIRMED') AND b.state IN ('HELD','CONFIRMED')",
    [roomId],
  );
  console.log(JSON.stringify({ reservations: exact.rows, overlapPairs: overlap.rows[0].count }));
}
run().catch(error => { console.error(error.code ?? error.message); process.exitCode = 1; })
  .finally(() => pool.end());
`;
  return JSON.parse(compose(['exec', '-T', '--index', '1', 'inventory', 'node', '-e', program, roomId, checkIn, checkOut]));
}

async function run() {
  assert.ok(!extra.length && (!mode || smoke), 'Usage: run.cjs [--smoke]');
  assert.equal(process.env.APP_PROFILE, 'test', 'Use config/test/.env');
  assert.equal(process.env.COMPOSE_PROJECT_NAME, 'booking-test', 'Use the isolated booking-test project');
  const k6 = spawnSync('k6', ['version'], { encoding: 'utf8', windowsHide: true });
  assert.equal(k6.status, 0, 'k6 executable was not found or could not run');
  const baseline = containers();
  summary.gatewayRate = checkLocalStack();
  const port = compose(['port', 'edge', '8080']).match(/^127\.0\.0\.1:(\d+)$/)?.[1];
  assert.ok(port, 'Edge must be available through a loopback port');
  const origin = 'http://127.0.0.1:' + port;
  assert.ok((await fetch(origin + '/health/ready', { signal: AbortSignal.timeout(4000) })).ok, 'Gateway readiness');

  mkdirSync(output, { recursive: true });
  summary.k6 = k6.stdout.trim();
  summary.revision = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  summary.origin = origin;
  summary.project = project;
  summary.startedAt = new Date().toISOString();
  summary.containers = baseline;
  const request = httpClient(origin);
  const resources = { runId, room: null, customers: [], stays: [] };
  const temporary = mkdtempSync(join(tmpdir(), 'booking-qas1-'));
  try {
    const admin = createTestAdmin();
    resources.admin = { email: admin.email };
    const session = expect(await request('/auth/login', {
      method: 'POST', body: { email: admin.email, password: admin.password },
    }), 200, 'Login setup admin');
    const room = expect(await request('/admin/rooms', {
      method: 'POST', token: session.accessToken, key: randomUUID(),
      body: { code: 'QAS1-' + randomUUID().slice(0, 12), capacity: 1, basePrice: '500000' },
    }), 201, 'Create test room');
    resources.room = { id: room.id, code: room.code };
    writeJson('resources.json', resources);
    const customers = await createCustomers(request, resources);
    const baseTime = Date.now();
    for (let round = 1; round <= config.rounds; round++) {
      const checkIn = day(baseTime, config.firstCheckInOffsetDays + round - 1);
      const checkOut = day(baseTime, config.firstCheckInOffsetDays + round);
      resources.stays.push({ round, checkIn, checkOut });
      writeJson('resources.json', resources);

      const preparation = { round, created: 0, retries: [] };
      summary.quotePreparation.push(preparation);
      const quotes = await createRoundQuotes(
        request, customers, { roomId: room.id, checkIn, checkOut, guestCount: 1 }, preparation,
      );
      const { attempts, exitCode } = startRound(origin, join(temporary, 'round.json'), quotes);
      await settle(request, quotes, attempts);
      appendFileSync(join(output, 'bookings.jsonl'),
        attempts.map((attempt) => JSON.stringify({ round, ...attempt }) + '\n').join(''));
      const evidence = readInventory(room.id, checkIn, checkOut);
      const winners = attempts.filter(({ state }) => state === 'AWAITING_PAYMENT');
      const unavailable = attempts.filter(({ state, reasonCode }) =>
        state === 'FAILED' && reasonCode === 'ROOM_UNAVAILABLE').length;
      const submissions = attempts.map(({ sentAt }) => sentAt);
      const result = {
        round, checkIn, checkOut, exitCode,
        attempts: attempts.length,
        accepted: attempts.filter(({ status, bookingId }) => status === 202 && bookingId).length,
        holds: winners.length, unavailable, inventory: evidence,
        unsettled: attempts.length - winners.length - unavailable,
        pollTransientErrors: attempts.reduce((count, attempt) => count + (attempt.pollTransientErrors?.length ?? 0), 0),
        submissionSpreadMs: submissions.length ? Math.max(...submissions) - Math.min(...submissions) : null,
      };
      summary.rounds.push(result);

      assert.equal(exitCode, 0, 'k6 checks in round ' + round);
      assert.equal(result.attempts, config.customers);
      assert.equal(result.accepted, config.customers);
      assert.equal(new Set(attempts.map(({ customerId }) => customerId)).size, config.customers);
      assert.equal(new Set(attempts.map(({ bookingId }) => bookingId)).size, config.customers);
      assert.equal(result.holds, config.expectedHoldsPerRound);
      assert.equal(unavailable, config.customers - config.expectedHoldsPerRound,
        'Round ' + round + ': unexpected or missing final state for ' + result.unsettled + ' bookings');
      assert.equal(evidence.overlapPairs, config.expectedOverlapPairs);
      assert.deepEqual(evidence.reservations.map(({ bookingId, state }) => ({ bookingId, state })),
        winners.map(({ bookingId }) => ({ bookingId, state: 'HELD' })));
      console.log('Round ' + round + '/' + config.rounds + ' passed: ' + result.holds + ' held, ' + unavailable + ' unavailable');
    }
    summary.finalContainers = containers();
    assert.deepEqual(summary.finalContainers, baseline, 'Containers were replaced or restarted during the run');
    summary.passed = true;
  } catch (error) {
    summary.failure = error.message;
    throw error;
  } finally {
    summary.finishedAt = new Date().toISOString();
    writeJson('summary.json', summary);
    rmSync(join(temporary, 'round.json'), { force: true });
    rmdirSync(temporary);
    console.log('Evidence: ' + output);
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
