import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { composeEnvFiles, databases, infrastructureKeys, readOptionalEnv, serviceTemplate, services, topologyKeys, workers, writeEnv } from '../env-files.mjs';
import { definitions } from '../rabbitmq/definitions.mjs';

const requested = process.argv[2] ?? 'dev';
const mode = requested === 'remote' ? 'dev' : requested;
if (!['dev', 'test', 'benchmark'].includes(mode)) throw Error('Use dev, test, or benchmark.');
const dev = mode === 'dev';
const directory = 'config/' + mode;
const oldMode = dev ? 'remote' : mode;
const legacyProfile = ['config/', 'config/legacy/'].map(prefix => prefix + oldMode).find(path => existsSync(join(path, '.env')));
const legacyFile = ['', 'config/legacy/'].map(prefix => prefix + '.env.booking-' + oldMode).find(existsSync);
const runtimePath = name => dev ? join('apps', name, '.env.dev') : join(directory, '.env.' + name);
const migrationPath = name => dev ? join('apps', name, '.env.migration') : join(directory, '.env.migrate-' + name);
const priorApplications = Object.fromEntries(services.map(name => [name, readOptionalEnv(runtimePath(name))]));
for (const name of services) {
  const allowed = new Set(Object.keys(serviceTemplate(name)));
  if (databases.includes(name)) allowed.add(name.toUpperCase() + '_MIGRATION_URL');
  if (name === 'api-gateway') for (const key of [...topologyKeys, 'DEV_ENV_ROOT']) allowed.add(key);
  for (const key of Object.keys(priorApplications[name])) {
    if (!allowed.has(key)) throw Error(key + ' does not belong in ' + name + ' environment');
  }
}
const existingTopology = readOptionalEnv(join(directory, '.env'));
const legacy = {
  ...(legacyFile ? readOptionalEnv(legacyFile) : {}),
  ...(legacyProfile ? readOptionalEnv(join(legacyProfile, '.env')) : {}),
  ...(dev ? priorApplications['api-gateway'] : {}),
  ...existingTopology,
};
if (legacyProfile) {
  for (const name of services) Object.assign(legacy, readOptionalEnv(join(legacyProfile, '.env.' + name)));
}
const anyExisting = legacyFile || legacyProfile || Object.keys(existingTopology).length || Object.values(priorApplications).some(values => Object.keys(values).length);

function freshCredentials() {
  const secret = () => randomBytes(32).toString('hex');
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const values = {
    IDENTITY_SIGNING_KEY_B64: Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64'),
    BOOKING_SERVICE_SECRET: secret(),
  };
  if (!dev) {
    values.POSTGRES_PASSWORD = secret();
    values.RABBITMQ_ADMIN_PASSWORD = secret();
    values.TEST_WEBHOOK_KEY = secret();
  }
  for (const name of databases) {
    const prefix = name.toUpperCase();
    values[prefix + '_DATABASE_URL'] = '';
    if (workers.includes(name)) values[prefix + '_BROKER_URL'] = '';
    if (dev) continue;
    const dbPassword = secret();
    values[prefix + '_DB_PASSWORD'] = dbPassword;
    values[prefix + '_DB_USER'] = name + '_app';
    values[prefix + '_DATABASE_URL'] = 'postgres://' + name + '_app:' + dbPassword + '@postgres:5432/' + name + '_db';
    if (workers.includes(name)) {
      const brokerPassword = secret();
      values[prefix + '_BROKER_PASSWORD'] = brokerPassword;
      values[prefix + '_BROKER_URL'] = 'amqp://' + name + ':' + brokerPassword + '@rabbitmq:5672/booking';
    }
  }
  return values;
}

const common = { ...(anyExisting ? {} : freshCredentials()), ...legacy };
const gatewayPort = existingTopology.GATEWAY_PORT ?? legacy.GATEWAY_PORT ?? (mode === 'benchmark' ? '18081' : mode === 'test' ? '18080' : '8080');
const topology = Object.fromEntries(topologyKeys.filter(key => common[key] !== undefined).map(key => [key, common[key]]));
Object.assign(topology, {
  COMPOSE_PROFILES: dev ? '' : 'local',
  COMPOSE_PROJECT_NAME: common.COMPOSE_PROJECT_NAME ?? 'booking-' + (dev ? 'remote' : mode),
  GATEWAY_PORT: gatewayPort,
});
if (mode === 'test') topology.INVENTORY_REPLICAS = '2';
if (!dev) {
  topology.SERVICE_ENV_DIR = './' + directory;
  topology.RABBITMQ_HOSTNAME = common.RABBITMQ_HOSTNAME ?? process.env.RABBITMQ_HOSTNAME ?? 'rabbitmq';
  // APP_PROFILE here guards destructive test drivers; it is never injected into services.
  topology.APP_PROFILE = 'test';
  topology.TEST_GATEWAY_URL = common.TEST_GATEWAY_URL ?? 'http://localhost:' + gatewayPort;
  if (common.RUN_PAYMENT_BENCHMARK !== undefined) topology.RUN_PAYMENT_BENCHMARK = common.RUN_PAYMENT_BENCHMARK;
  for (const [key, file] of Object.entries(composeEnvFiles)) topology[key] = './' + directory + '/' + file;
}

const select = (template, source) => Object.fromEntries(Object.entries(template).map(([key, value]) => [key, source[key] ?? value]));
const legacyMigrations = dev ? readOptionalEnv('infra/postgres/.env.dev') : readOptionalEnv(join(directory, '.env.migrate'));
const sharedSecret = priorApplications.identity.BOOKING_SERVICE_SECRET ?? common.BOOKING_SERVICE_SECRET;
const runtimeFiles = {};
for (const name of services) {
  const template = serviceTemplate(name);
  const source = { ...common, BOOKING_SERVICE_SECRET: sharedSecret, ...priorApplications[name] };
  const runtime = select(template, source);
  // Each file retains its own profile/port/endpoints after the one-time upgrade.
  runtime.APP_PROFILE = priorApplications[name].APP_PROFILE ?? (dev ? 'dev' : 'test');
  runtime.PORT = priorApplications[name].PORT ?? (dev ? template.PORT : '3000');
  runtime.HTTP_BIND_HOST = priorApplications[name].HTTP_BIND_HOST ?? (dev ? '127.0.0.1' : '0.0.0.0');
  if ('CORS_ORIGINS' in template) runtime.CORS_ORIGINS = priorApplications[name].CORS_ORIGINS ?? common.CORS_ORIGINS ?? 'http://localhost:5173,http://localhost:' + gatewayPort;
  if (mode === 'test' && 'CORS_ORIGINS' in template) {
    const origins = runtime.CORS_ORIGINS.split(',').map(value => value.trim()).filter(Boolean);
    runtime.CORS_ORIGINS = [...new Set([...origins, 'http://localhost:3001', 'http://127.0.0.1:3001'])].join(',');
  }
  if (name === 'api-gateway') {
    runtime.PORT = priorApplications[name].PORT ?? (dev ? gatewayPort : '3000');
    runtime.GATEWAY_STANDARD_RATE = priorApplications[name].GATEWAY_STANDARD_RATE ?? common.GATEWAY_STANDARD_RATE ?? String(mode === 'benchmark');
  }
  if (name === 'payment') runtime.PAYMENT_ADAPTER = priorApplications[name].PAYMENT_ADAPTER ?? common.PAYMENT_ADAPTER ?? (dev ? 'disabled' : 'test');
  for (const dependency of databases) {
    const key = dependency.toUpperCase() + '_URL';
    if (key in template) runtime[key] = priorApplications[name][key] ?? (dev ? template[key] : 'http://edge:' + template[key].split(':').pop());
  }
  if (priorApplications[name].NODE_EXTRA_CA_CERTS === undefined && common.REMOTE_CA_FILE) {
    runtime.NODE_EXTRA_CA_CERTS = dev ? resolve(common.REMOTE_CA_FILE).replaceAll('\\', '/') : '/etc/booking/remote-ca.pem';
  }
  if (databases.includes(name)) {
    const prefix = name.toUpperCase();
    const previousMigration = readOptionalEnv(migrationPath(name));
    const migrationUrl = previousMigration[prefix + '_MIGRATION_URL'] ?? priorApplications[name][prefix + '_MIGRATION_URL'] ?? legacyMigrations[prefix + '_MIGRATION_URL'] ?? (!runtime[prefix + '_DATABASE_URL'] ? common[prefix + '_MIGRATION_URL'] : undefined);
    if (migrationUrl) {
      if (runtime[prefix + '_DATABASE_URL']) {
        const current = new URL(runtime[prefix + '_DATABASE_URL']);
        const owner = new URL(migrationUrl);
        if (current.hostname !== owner.hostname || (current.port || '5432') !== (owner.port || '5432') || current.pathname !== owner.pathname) {
          throw Error('Cannot merge different database targets for ' + name);
        }
      }
      // Keep the existing schema owner's account so no remote privilege changes are required.
      runtime[prefix + '_DATABASE_URL'] = migrationUrl;
      if (previousMigration.NODE_EXTRA_CA_CERTS) runtime.NODE_EXTRA_CA_CERTS = previousMigration.NODE_EXTRA_CA_CERTS;
    }
  }
  runtimeFiles[name] = runtime;
}

// Verify legacy shared values have a service-owned destination before writing.
if (sharedSecret && (!runtimeFiles.identity.BOOKING_SERVICE_SECRET || !runtimeFiles.booking.BOOKING_SERVICE_SECRET)) throw Error('Service authentication configuration is incomplete');
for (const name of services) writeEnv(runtimePath(name), runtimeFiles[name]);
writeEnv(join(directory, '.env'), topology);
// Optional container CA config needs an existing file even when no custom CA is used.
const emptyCa = 'config/empty-ca.crt';
if (!existsSync(emptyCa)) writeFileSync(emptyCa, '', { mode: 0o644, flag: 'wx' });
if (!dev) {
  const infrastructure = {};
  for (const [file, keys] of Object.entries(infrastructureKeys)) {
    const values = { ...common, ...readOptionalEnv(join(directory, file)) };
    if (file === '.env.postgres') {
      for (const name of databases) {
        const prefix = name.toUpperCase();
        const connection = new URL(runtimeFiles[name][prefix + '_DATABASE_URL']);
        values[prefix + '_DB_USER'] = decodeURIComponent(connection.username);
        values[prefix + '_DB_PASSWORD'] = decodeURIComponent(connection.password);
      }
    }
    const selected = Object.fromEntries(keys.filter(key => values[key] !== undefined).map(key => [key, values[key]]));
    Object.assign(infrastructure, selected);
    writeEnv(join(directory, file), selected);
  }
  const brokerFile = join(directory, 'rabbitmq-definitions.json');
  if (!existsSync(brokerFile)) {
    const previous = legacyProfile && join(legacyProfile, 'rabbitmq-definitions.json');
    const oldBroker = legacyFile && (common.RABBITMQ_DEFINITIONS_FILE ?? legacyFile + '-rabbitmq.json');
    mkdirSync(directory, { recursive: true });
    writeFileSync(brokerFile, previous && existsSync(previous) ? readFileSync(previous) : oldBroker && existsSync(oldBroker) ? readFileSync(oldBroker) : JSON.stringify(definitions(new Map(Object.entries(infrastructure)))) + '\n');
  }
}
// Delete obsolete env files only after the chosen URL is safely written in the service file.
for (const name of databases) if (existsSync(migrationPath(name))) unlinkSync(migrationPath(name));
const oldCombined = dev ? 'infra/postgres/.env.dev' : join(directory, '.env.migrate');
if (existsSync(oldCombined)) unlinkSync(oldCombined);
console.log('Prepared one database account/URL per service for ' + mode + '; migrations use the same service env.');
