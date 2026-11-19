import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { databases, envGroups, formatEnv, workers } from '../env-files.mjs';
import { definitions } from '../rabbitmq/definitions.mjs';

const mode = process.argv[2] ?? 'dev';
if (!['dev', 'test', 'benchmark', 'remote'].includes(mode)) throw Error('Use dev, test, benchmark, or remote.');
const remote = mode === 'remote';
const directory = 'config/' + mode;
const legacyPath = mode === 'dev' ? '.env.booking' : '.env.booking-' + mode;
if (existsSync(directory)) throw Error(directory + ' already exists. Edit its configuration files directly.');
const profile = mode === 'test' || mode === 'benchmark' ? 'test' : 'dev';
const legacy = existsSync(legacyPath) ? new Map(Object.entries(parseEnv(readFileSync(legacyPath, 'utf8')))) : undefined;

function generate() {
  const config = new Map();
  const secret = () => randomBytes(32).toString('hex');
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  config.set('APP_PROFILE', profile);
  config.set('COMPOSE_PROJECT_NAME', 'booking-' + mode);
  config.set('GATEWAY_STANDARD_RATE', mode === 'benchmark' ? 'true' : 'false');
  config.set('GATEWAY_PORT', mode === 'benchmark' ? '18081' : mode === 'test' ? '18080' : '8080');
  config.set('CORS_ORIGINS', 'http://localhost:5173,http://localhost:' + config.get('GATEWAY_PORT'));
  config.set('IDENTITY_SIGNING_KEY_B64', Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64'));
  config.set('JWT_ISSUER', 'booking-identity');
  config.set('DEMO_ADMIN_EMAIL', 'admin@example.test');
  config.set('DEMO_ADMIN_PASSWORD', secret());
  config.set('DEMO_CUSTOMER_EMAIL', 'customer@example.test');
  config.set('DEMO_CUSTOMER_PASSWORD', secret());
  config.set('BOOKING_SERVICE_SECRET', secret());
  config.set('PAYMENT_ADAPTER', profile === 'test' ? 'test' : 'disabled');
  if (profile === 'test') config.set('TEST_WEBHOOK_KEY', secret());

  if (remote) {
    config.set('REMOTE_CA_FILE', '');
  } else {
    config.set('POSTGRES_PASSWORD', secret());
    config.set('RABBITMQ_ADMIN_PASSWORD', secret());
  }

  for (const service of databases) {
    const name = service.toUpperCase();
    if (remote) {
      config.set(name + '_DATABASE_URL', '');
      config.set(name + '_MIGRATION_URL', '');
      if (workers.includes(service)) config.set(name + '_BROKER_URL', '');
      continue;
    }
    const dbPassword = secret();
    const migrationPassword = secret();
    config.set(name + '_DB_PASSWORD', dbPassword);
    config.set(name + '_MIGRATION_PASSWORD', migrationPassword);
    config.set(name + '_DATABASE_URL', 'postgres://' + service + '_app:' + dbPassword + '@postgres:5432/' + service + '_db');
    config.set(name + '_MIGRATION_URL', 'postgres://' + service + '_migration:' + migrationPassword + '@postgres:5432/' + service + '_db');
    if (workers.includes(service)) {
      const brokerPassword = secret();
      config.set(name + '_BROKER_PASSWORD', brokerPassword);
      config.set(name + '_BROKER_URL', 'amqp://' + service + ':' + brokerPassword + '@rabbitmq:5672/booking');
    }
  }
  return config;
}

const config = legacy ?? generate();
config.set('SERVICE_ENV_DIR', './' + directory);
if (!config.has('GATEWAY_STANDARD_RATE')) config.set('GATEWAY_STANDARD_RATE', 'false');
const groups = envGroups(mode);
const knownKeys = new Set(Object.values(groups).flat());
for (const key of config.keys()) {
  if (key !== 'RABBITMQ_DEFINITIONS_FILE' && !knownKeys.has(key)) throw Error('No configuration file for ' + key + '.');
}
const files = Object.entries(groups).map(([name, keys]) => {
  const entries = keys.filter(key => config.has(key) || (name === '.env.payment' && key.startsWith('SEPAY_')))
    .map(key => [key, config.get(key) ?? '']);
  return [name, formatEnv(entries)];
});
if (!remote) {
  const brokerFile = legacy
    ? readFileSync(legacy.get('RABBITMQ_DEFINITIONS_FILE') || legacyPath + '-rabbitmq.json')
    : JSON.stringify(definitions(config)) + '\n';
  files.push(['rabbitmq-definitions.json', brokerFile]);
}

mkdirSync('config', { mode: 0o700, recursive: true });
const staging = mkdtempSync(join('config', '.env-staging-'));
try {
  for (const [name, content] of files) {
    writeFileSync(join(staging, name), content, { mode: name.endsWith('.json') ? 0o644 : 0o600, flag: 'wx' });
  }
  renameSync(staging, directory);
} finally {
  if (existsSync(staging)) {
    for (const name of readdirSync(staging)) unlinkSync(join(staging, name));
    rmdirSync(staging);
  }
}
console.log((legacy ? 'Migrated existing credentials to ' : 'Created ') + directory + '.');
