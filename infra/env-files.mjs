import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

export const databases = ['identity', 'inventory', 'booking', 'payment'];
export const workers = ['inventory', 'booking', 'payment'];
export const backendKeys = {
  identity: ['IDENTITY_DATABASE_URL', 'IDENTITY_SIGNING_KEY_B64'],
  inventory: ['INVENTORY_DATABASE_URL', 'INVENTORY_BROKER_URL'],
  booking: ['BOOKING_DATABASE_URL', 'BOOKING_BROKER_URL'],
  payment: [
    'PAYMENT_DATABASE_URL', 'PAYMENT_BROKER_URL', 'PAYMENT_ADAPTER', 'SEPAY_WEBHOOK_KEY',
    'SEPAY_SANDBOX_API_TOKEN', 'SEPAY_BANK_CODE', 'SEPAY_BANK_ACCOUNT_ID', 'SEPAY_BANK_NAME',
    'SEPAY_ACCOUNT_NUMBER', 'TEST_WEBHOOK_KEY',
  ],
  'api-gateway': ['GATEWAY_STANDARD_RATE'],
};

export const migrationKeys = databases.map(name => name.toUpperCase() + '_MIGRATION_URL');
const sharedKeys = [
  'COMPOSE_PROFILES', 'RABBITMQ_HOSTNAME', 'MIGRATE_ENV_FILE', 'SERVICE_ENV_DIR', 'APP_PROFILE', 'COMPOSE_PROJECT_NAME', 'GATEWAY_PORT', 'CORS_ORIGINS',
  'JWT_ISSUER', 'BOOKING_SERVICE_SECRET', 'REMOTE_CA_FILE', 'NODE_EXTRA_CA_CERTS',
];

export const devEnvGroups = {
  ...Object.fromEntries(Object.entries(backendKeys).map(([name, keys]) => ['apps/' + name + '/.env.dev', keys])),
  'apps/identity/.env.dev': [...backendKeys.identity, 'BOOKING_SERVICE_SECRET'],
  'apps/api-gateway/.env.dev': [
    ...backendKeys['api-gateway'], 'APP_PROFILE', 'COMPOSE_PROJECT_NAME', 'GATEWAY_PORT',
    'CORS_ORIGINS', 'JWT_ISSUER', 'REMOTE_CA_FILE', 'NODE_EXTRA_CA_CERTS', 'DEV_ENV_ROOT', 'COMPOSE_PROFILES',
  ],
  ...Object.fromEntries(databases.map(name => ['apps/' + name + '/.env.migration', [name.toUpperCase() + '_MIGRATION_URL']])),
};

export const composeEnvFiles = {
  IDENTITY_ENV_FILE: '.env.identity',
  INVENTORY_ENV_FILE: '.env.inventory',
  BOOKING_ENV_FILE: '.env.booking',
  PAYMENT_ENV_FILE: '.env.payment',
  GATEWAY_ENV_FILE: '.env.api-gateway',
  ...Object.fromEntries(databases.map(name => [name.toUpperCase() + '_MIGRATION_ENV_FILE', '.env.migrate-' + name])),
};

export function envGroups(mode) {
  const common = mode === 'remote' ? sharedKeys : [...sharedKeys, ...Object.keys(composeEnvFiles)];
  const groups = {
    '.env': mode === 'test' ? [...common, 'TEST_GATEWAY_URL', 'RUN_PAYMENT_BENCHMARK'] : common,
    ...Object.fromEntries(databases.map(name => ['.env.migrate-' + name, [name.toUpperCase() + '_MIGRATION_URL']])),
    ...Object.fromEntries(Object.entries(backendKeys).map(([name, keys]) => ['.env.' + name, keys])),
  };
  if (mode !== 'remote') {
    groups['.env.postgres'] = ['POSTGRES_PASSWORD', ...databases.flatMap(name => [
      name.toUpperCase() + '_DB_PASSWORD', name.toUpperCase() + '_MIGRATION_PASSWORD',
    ])];
    groups['.env.rabbitmq'] = ['RABBITMQ_ADMIN_PASSWORD', ...workers.map(name => name.toUpperCase() + '_BROKER_PASSWORD')];
  }
  return groups;
}

export function readEnvFiles(groups, directory = '.', ignoredKeys = new Set()) {
  const settings = {};
  for (const [name, keys] of Object.entries(groups)) {
    const path = join(directory, name);
    let entries;
    if (!existsSync(path) && (name.includes('migration') || name.startsWith('.env.migrate-'))) {
      const legacy = name.startsWith('apps/') ? join(directory, 'infra/postgres/.env.dev') : join(directory, '.env.migrate');
      const previous = parseEnv(readFileSync(legacy, 'utf8'));
      entries = Object.fromEntries(Object.entries(previous).filter(([key]) => keys.includes(key)));
    } else {
      entries = parseEnv(readFileSync(path, 'utf8'));
    }
    for (const [key, value] of Object.entries(entries)) {
      if (ignoredKeys.has(key)) continue;
      if (!keys.includes(key)) throw Error(key + ' does not belong in ' + path);
      settings[key] = value;
    }
  }
  return settings;
}

export function formatEnv(entries) {
  return entries.map(([key, value]) => {
    if (/^[A-Za-z0-9_./:=@,+%?&;!-]*$/.test(value)) return key + '=' + value;
    if (!/['\r\n]/.test(value) && !value.endsWith('\\')) return key + "='" + value + "'";
    if (!/["\\$\r\n]/.test(value)) return key + '="' + value + '"';
    throw Error('Cannot write dotenv value for ' + key + '.');
  }).join('\n') + '\n';
}
