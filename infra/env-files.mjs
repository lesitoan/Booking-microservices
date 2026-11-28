import { readFileSync, existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

export const databases = ['identity', 'inventory', 'booking', 'payment'];
export const workers = ['inventory', 'booking', 'payment'];
export const services = [...databases, 'api-gateway'];
const repository = fileURLToPath(new URL('../', import.meta.url));

export function serviceTemplate(name) {
  if (!services.includes(name)) throw Error('Unknown service');
  const file = '.env.example';
  return parseEnv(readFileSync(join(repository, 'apps', name, file), 'utf8'));
}

export function readOptionalEnv(path) {
  return existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {};
}

export function validateServiceEnvironment(name, values) {
  const allowed = new Set(Object.keys(serviceTemplate(name)));
  for (const key of Object.keys(values)) {
    if (!allowed.has(key)) throw Error(key + ' does not belong in ' + name + ' environment');
  }
  return values;
}

export const composeEnvFiles = {
  IDENTITY_ENV_FILE: '.env.identity', INVENTORY_ENV_FILE: '.env.inventory',
  BOOKING_ENV_FILE: '.env.booking', PAYMENT_ENV_FILE: '.env.payment', GATEWAY_ENV_FILE: '.env.api-gateway',
};

export const infrastructureKeys = {
  '.env.postgres': ['POSTGRES_PASSWORD', ...databases.flatMap(name => [name.toUpperCase() + '_DB_USER', name.toUpperCase() + '_DB_PASSWORD'])],
  '.env.rabbitmq': ['RABBITMQ_ADMIN_PASSWORD', ...workers.map(name => name.toUpperCase() + '_BROKER_PASSWORD')],
};

export const topologyKeys = [
  'COMPOSE_PROFILES', 'COMPOSE_PROJECT_NAME', 'GATEWAY_PORT', 'RABBITMQ_HOSTNAME',
  'SERVICE_ENV_DIR', 'REMOTE_CA_FILE', 'EDGE_TRUSTED_PROXY', 'GATEWAY_PROXY_CIDRS', ...Object.keys(composeEnvFiles),
  'IDENTITY_IMAGE_TAG', 'INVENTORY_IMAGE_TAG', 'BOOKING_IMAGE_TAG', 'PAYMENT_IMAGE_TAG', 'GATEWAY_IMAGE_TAG',
];

export function writeEnv(path, values) {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = path + '.tmp-' + process.pid;
  writeFileSync(temporary, formatEnv(Object.entries(values)), { mode: 0o600, flag: 'wx' });
  renameSync(temporary, path);
}

export function formatEnv(entries) {
  return entries.map(([key, value]) => {
    if (/^[A-Za-z0-9_./:=@,+%?&;!-]*$/.test(value)) return key + '=' + value;
    if (!/['\r\n]/.test(value) && !value.endsWith('\\')) return key + "='" + value + "'";
    if (!/["\\$\r\n]/.test(value)) return key + '="' + value + '"';
    throw Error('Cannot write dotenv value for ' + key + '.');
  }).join('\n') + '\n';
}
