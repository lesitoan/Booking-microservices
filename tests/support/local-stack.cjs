const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

const project = 'booking-test';
const origin = 'http://127.0.0.1:18080';

function compose(args) {
  return execFileSync('docker', ['compose','-p', project, '--env-file','config/test/.env', ...args], {
    encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024,
  }).trim();
}

function checkLocalStack() {
  assert.equal(compose(['port','edge','8080']), '127.0.0.1:18080', 'Start the shared backend with npm run local:up');
  const check = [
    "const p = process.argv[1].toUpperCase();",
    "const db = process.env[p + '_DATABASE_URL']; const broker = process.env[p + '_BROKER_URL'];",
    "const local = process.env.APP_PROFILE === 'test' && new URL(db).hostname === 'postgres' &&",
    "  (p === 'IDENTITY' || new URL(broker).hostname === 'rabbitmq') &&",
    "  (p !== 'PAYMENT' || process.env.PAYMENT_ADAPTER === 'test'); console.log(local);",
  ].join(' ');
  for (const service of ['identity','inventory','booking','payment']) {
    assert.equal(compose(['exec','-T',service,'node','-e',check,service]), 'true', 'Expected local test ' + service);
  }
  const gateway = compose(['exec','-T','gateway','node','-p',
    "JSON.stringify({profile:process.env.APP_PROFILE,standard:process.env.GATEWAY_STANDARD_RATE==='true'})"]);
  const {profile, standard} = JSON.parse(gateway);
  assert.equal(profile, 'test', 'Expected a local test Gateway');
  assert.equal(compose(['exec','-T','postgres','psql','-U','postgres','-Atc','SHOW track_commit_timestamp']), 'on', 'Start the shared backend with npm run local:up');
  return { profile: standard ? 'standard' : 'test', publicReadLimitPerMinutePerReplica: standard ? 1800 : 30000 };
}

module.exports = { compose, checkLocalStack, origin, project };
