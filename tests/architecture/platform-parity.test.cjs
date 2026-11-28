const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const messagingServices = ['booking', 'inventory', 'payment'];

function normalizeSource(file) {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}

function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

test('duplicated messaging and envelope infrastructure stays consistent across booking, inventory, and payment', () => {
  const baselineMessaging = normalizeSource(
    path.resolve('apps', messagingServices[0], 'src/platform/messaging.ts'),
  );
  const baselineEnvelope = normalizeSource(
    path.resolve('apps', messagingServices[0], 'src/contracts/events/envelope.ts'),
  );

  assert.ok(
    baselineMessaging.includes('pg_advisory_xact_lock'),
    'messaging.ts must preserve inbox advisory lock',
  );
  assert.ok(
    baselineMessaging.includes('INSERT INTO outbox'),
    'messaging.ts must preserve transactional outbox enqueue',
  );

  for (const service of messagingServices.slice(1)) {
    const candidateMessaging = normalizeSource(
      path.resolve('apps', service, 'src/platform/messaging.ts'),
    );
    assert.equal(
      sha256(candidateMessaging),
      sha256(baselineMessaging),
      `apps/${service}/src/platform/messaging.ts drifted from apps/${messagingServices[0]}/src/platform/messaging.ts`,
    );

    const candidateEnvelope = normalizeSource(
      path.resolve('apps', service, 'src/contracts/events/envelope.ts'),
    );
    assert.equal(
      sha256(candidateEnvelope),
      sha256(baselineEnvelope),
      `apps/${service}/src/contracts/events/envelope.ts drifted from apps/${messagingServices[0]}/src/contracts/events/envelope.ts`,
    );
  }
});
