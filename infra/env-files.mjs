import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

export const databases = ['identity', 'inventory', 'booking', 'payment'];
export const workers = ['inventory', 'booking', 'payment'];
export const backendKeys = {
  identity: [
    'IDENTITY_DATABASE_URL', 'IDENTITY_SIGNING_KEY_B64',
    'DEMO_ADMIN_EMAIL', 'DEMO_ADMIN_PASSWORD', 'DEMO_CUSTOMER_EMAIL', 'DEMO_CUSTOMER_PASSWORD',
  ],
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
  'SERVICE_ENV_DIR', 'APP_PROFILE', 'COMPOSE_PROJECT_NAME', 'GATEWAY_PORT', 'CORS_ORIGINS',
  'JWT_ISSUER', 'BOOKING_SERVICE_SECRET', 'REMOTE_CA_FILE', 'NODE_EXTRA_CA_CERTS',
];

export function envGroups(mode) {
  const groups = {
    '.env': mode === 'test' ? [...sharedKeys, 'TEST_GATEWAY_URL', 'RUN_PAYMENT_BENCHMARK'] : sharedKeys,
    '.env.migrate': migrationKeys,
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

export function readProfile(directory, mode) {
  const settings = {};
  for (const [name, keys] of Object.entries(envGroups(mode))) {
    const path = join(directory, name);
    const entries = parseEnv(readFileSync(path, 'utf8'));
    for (const [key, value] of Object.entries(entries)) {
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
