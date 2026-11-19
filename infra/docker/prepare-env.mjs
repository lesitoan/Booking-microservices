import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { parseEnv } from 'node:util';
import { composeEnvFiles, databases, devEnvGroups, envGroups, formatEnv, readEnvFiles, workers } from '../env-files.mjs';
import { definitions } from '../rabbitmq/definitions.mjs';

const requestedMode = process.argv[2] ?? 'dev';
const mode = requestedMode === 'remote' ? 'dev' : requestedMode;
if (!['dev', 'test', 'benchmark'].includes(mode)) throw Error('Use dev, test, or benchmark.');
const dev = mode === 'dev';
const directory = 'config/' + mode;
const previousMode = dev ? 'remote' : mode;
const previousProfile = ['config/', 'config/legacy/'].map(prefix => prefix + previousMode)
  .find(path => existsSync(join(path, '.env')));
const legacyPath = ['', 'config/legacy/'].map(prefix => prefix + '.env.booking-' + previousMode).find(existsSync);
const profile = dev ? 'dev' : 'test';
const groups = dev ? devEnvGroups : envGroups(mode);
const existingDevFile = dev && Object.keys(groups).find(existsSync);
if (existingDevFile) throw Error(existingDevFile + ' already exists. Edit the dev files directly.');
const legacyAccountKeys = new Set(['DEMO_ADMIN_EMAIL', 'DEMO_ADMIN_PASSWORD', 'DEMO_CUSTOMER_EMAIL', 'DEMO_CUSTOMER_PASSWORD']);

function generate() {
  const config = new Map();
  const secret = () => randomBytes(32).toString('hex');
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  config.set('APP_PROFILE', profile);
  config.set('COMPOSE_PROFILES', dev ? '' : 'local');
  config.set('COMPOSE_PROJECT_NAME', 'booking-' + (dev ? 'remote' : mode));
  config.set('GATEWAY_STANDARD_RATE', mode === 'benchmark' ? 'true' : 'false');
  config.set('GATEWAY_PORT', mode === 'benchmark' ? '18081' : mode === 'test' ? '18080' : '8080');
  config.set('CORS_ORIGINS', 'http://localhost:5173,http://localhost:' + config.get('GATEWAY_PORT'));
  config.set('IDENTITY_SIGNING_KEY_B64', Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64'));
  config.set('JWT_ISSUER', 'booking-identity');
  config.set('BOOKING_SERVICE_SECRET', secret());
  config.set('PAYMENT_ADAPTER', profile === 'test' ? 'test' : 'disabled');
  if (profile === 'test') config.set('TEST_WEBHOOK_KEY', secret());

  if (dev) {
    config.set('REMOTE_CA_FILE', '');
  } else {
    config.set('POSTGRES_PASSWORD', secret());
    config.set('RABBITMQ_ADMIN_PASSWORD', secret());
  }

  for (const service of databases) {
    const name = service.toUpperCase();
    if (dev) {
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

const previous = previousProfile ? readEnvFiles(envGroups(previousMode), previousProfile, legacyAccountKeys) :
  legacyPath ? parseEnv(readFileSync(legacyPath, 'utf8')) : undefined;
const config = previous ? new Map(Object.entries(previous).filter(([key]) => !legacyAccountKeys.has(key))) : generate();
config.delete('MIGRATE_ENV_FILE');
if (!dev && !config.has('RABBITMQ_HOSTNAME')) config.set('RABBITMQ_HOSTNAME', process.env.RABBITMQ_HOSTNAME ?? 'rabbitmq');
config.set('COMPOSE_PROFILES', dev ? '' : 'local');
if (dev) {
  config.delete('SERVICE_ENV_DIR');
  config.set('DEV_ENV_ROOT', '.');
} else {
  config.set('SERVICE_ENV_DIR', './' + directory);
  for (const [key, file] of Object.entries(composeEnvFiles)) config.set(key, './' + directory + '/' + file);
}
if (!config.has('GATEWAY_STANDARD_RATE')) config.set('GATEWAY_STANDARD_RATE', 'false');
const knownKeys = new Set(Object.values(groups).flat());
for (const key of config.keys()) {
  if (key !== 'RABBITMQ_DEFINITIONS_FILE' && !knownKeys.has(key)) throw Error('No configuration file for ' + key + '.');
}
const files = Object.entries(groups).map(([name, keys]) => {
  const entries = keys.filter(key => config.has(key) || key.startsWith('SEPAY_'))
    .map(key => [key, config.get(key) ?? '']);
  return [name, formatEnv(entries)];
});
if (dev) {
  const created = [];
  try {
    for (const [path, content] of files) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content, { mode: 0o600, flag: 'wx' });
      created.push(path);
    }
  } catch (error) {
    for (const path of created) unlinkSync(path);
    throw error;
  }
  console.log('Dev environment is in apps/*/.env.dev and infra/postgres/.env.dev.');
} else if (previousProfile === directory) {
  const updated = files.filter(([name]) => name === '.env' || name === '.env.identity' || !existsSync(join(directory, name)));
  const staging = mkdtempSync(join(directory, '.env-staging-'));
  try {
    for (const [name, content] of updated) {
      writeFileSync(join(staging, name), content, { mode: 0o600, flag: 'wx' });
    }
    for (const [name] of updated) renameSync(join(staging, name), join(directory, name));
  } finally {
    for (const name of readdirSync(staging)) unlinkSync(join(staging, name));
    rmdirSync(staging);
  }
  console.log('Ready to use ' + directory + '.');
} else {
  const legacyBrokerPath = config.get('RABBITMQ_DEFINITIONS_FILE');
  const brokerFile = previousProfile ? readFileSync(join(previousProfile, 'rabbitmq-definitions.json')) :
    legacyPath ? readFileSync(legacyBrokerPath && existsSync(legacyBrokerPath) ? legacyBrokerPath :
      join(dirname(legacyPath), basename(legacyBrokerPath || legacyPath + '-rabbitmq.json'))) :
      JSON.stringify(definitions(config)) + '\n';
  files.push(['rabbitmq-definitions.json', brokerFile]);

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
  console.log((previous ? 'Migrated existing credentials to ' : 'Created ') + directory + '.');
}
