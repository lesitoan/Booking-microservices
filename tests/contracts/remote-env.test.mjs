import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { rootCertificates } from 'node:tls';
import { databases, readOptionalEnv, serviceTemplate, services, writeEnv } from '../../infra/env-files.mjs';
import { loadIdentityAdminEnvironment, loadRemoteEnvironment, loadServiceEnvironment } from '../../infra/remote-env.mjs';

const generator = fileURLToPath(new URL('../../infra/docker/prepare-env.mjs', import.meta.url));
function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'booking-env-'));
  t.after(() => {
    assert.ok(directory.startsWith(join(tmpdir(), 'booking-env-')));
    rmSync(directory, { recursive: true });
  });
  return directory;
}
function generate(directory, mode = 'dev') {
  execFileSync(process.execPath, [generator, mode], { cwd: directory, stdio: 'pipe' });
}
function runtimePath(directory, name) { return join(directory, 'apps', name, '.env.dev'); }

test('each service loads only its own complete configuration and preserves custom endpoints', t => {
  const directory = fixture(t);
  generate(directory);
  const inventoryPath = runtimePath(directory, 'inventory');
  const inventory = readOptionalEnv(inventoryPath);
  Object.assign(inventory, { PORT: '9182', IDENTITY_URL: 'http://custom-identity:9000', JWT_ISSUER: 'inventory-issuer' });
  writeEnv(inventoryPath, inventory);
  const gatewayPath = runtimePath(directory, 'api-gateway');
  writeEnv(gatewayPath, { ...readOptionalEnv(gatewayPath), JWT_ISSUER: 'gateway-issuer', PORT: '9180' });
  const system = { Path: 'system-path', UNRELATED_SECRET: 'private', SEPAY_WEBHOOK_KEY: 'foreign-secret' };
  const { applications, migrations } = loadRemoteEnvironment({ directory, system });
  assert.equal(applications.inventory.PORT, '9182');
  assert.equal(applications.inventory.IDENTITY_URL, 'http://custom-identity:9000');
  assert.equal(applications.inventory.JWT_ISSUER, 'inventory-issuer');
  assert.equal(applications['api-gateway'].PORT, '9180');
  for (const name of services) {
    assert.equal(applications[name].Path, 'system-path');
    assert.equal(applications[name].UNRELATED_SECRET, undefined);
    assert.deepEqual(Object.keys(readOptionalEnv(runtimePath(directory, name))).sort(), Object.keys(serviceTemplate(name)).sort());
    assert.equal(Object.keys(applications[name]).some(key => key.endsWith('_MIGRATION_URL')), false);
  }
  assert.equal(applications.inventory.SEPAY_WEBHOOK_KEY, undefined);
  for (const name of databases) {
    assert.equal(migrations[name][name.toUpperCase() + '_DATABASE_URL'], applications[name][name.toUpperCase() + '_DATABASE_URL']);
    assert.deepEqual(Object.keys(migrations[name]).sort(), ['NODE_EXTRA_CA_CERTS', 'Path', name.toUpperCase() + '_DATABASE_URL'].sort());
  }
  generate(directory);
  assert.deepEqual(readOptionalEnv(inventoryPath), inventory, 'preparing again must preserve service overrides');
});

test('a service and Identity admin do not require another service env or topology file', t => {
  const directory = fixture(t);
  writeEnv(runtimePath(directory, 'identity'), { ...serviceTemplate('identity'), IDENTITY_DATABASE_URL: 'identity-only', NODE_EXTRA_CA_CERTS: 'identity-ca.pem' });
  const env = loadServiceEnvironment('identity', { directory, system: {} });
  assert.equal(env.IDENTITY_DATABASE_URL, 'identity-only');
  const admin = loadIdentityAdminEnvironment({ directory, system: {} });
  assert.deepEqual(admin, { IDENTITY_DATABASE_URL: 'identity-only', NODE_EXTRA_CA_CERTS: 'identity-ca.pem' });
  assert.equal(existsSync(runtimePath(directory, 'api-gateway')), false);
});

test('rejects foreign credentials and keeps node env-file override semantics', t => {
  const directory = fixture(t);
  const path = runtimePath(directory, 'inventory');
  writeEnv(path, { ...serviceTemplate('inventory'), INVENTORY_DATABASE_URL: 'from-file' });
  assert.equal(loadServiceEnvironment('inventory', { directory, system: { INVENTORY_DATABASE_URL: 'from-shell' } }).INVENTORY_DATABASE_URL, 'from-shell');
  writeEnv(path, { ...readOptionalEnv(path), PAYMENT_DATABASE_URL: 'misplaced' });
  assert.throws(() => loadServiceEnvironment('inventory', { directory, system: {} }), /PAYMENT_DATABASE_URL does not belong/);
});

test('upgrades sparse legacy dev files without rotating credentials or copying shared config into Gateway', t => {
  const directory = fixture(t);
  writeEnv(runtimePath(directory, 'identity'), { IDENTITY_DATABASE_URL: 'postgres://identity_app:old@db:5432/identity_db', IDENTITY_SIGNING_KEY_B64: 'existing-signing', BOOKING_SERVICE_SECRET: 'existing-service-auth' });
  writeEnv(runtimePath(directory, 'booking'), { BOOKING_DATABASE_URL: 'postgres://booking_app:old@db:5432/booking_db', BOOKING_BROKER_URL: 'existing-broker' });
  writeEnv(runtimePath(directory, 'payment'), { PAYMENT_DATABASE_URL: 'postgres://payment_app:old@db:5432/payment_db', PAYMENT_ADAPTER: 'test', SEPAY_SANDBOX_API_TOKEN: 'test$token' });
  writeEnv(runtimePath(directory, 'api-gateway'), { APP_PROFILE: 'dev', JWT_ISSUER: 'existing-issuer', GATEWAY_PORT: '9080', CORS_ORIGINS: 'http://localhost:5173', REMOTE_CA_FILE: 'custom-ca.pem', COMPOSE_PROJECT_NAME: 'existing-project' });
  writeEnv(join(directory, 'infra/postgres/.env.dev'), { IDENTITY_MIGRATION_URL: 'postgres://identity_migrator:owner@db:5432/identity_db', BOOKING_MIGRATION_URL: 'postgres://booking_migrator:owner@db:5432/booking_db', PAYMENT_MIGRATION_URL: 'postgres://payment_migrator:owner@db:5432/payment_db' });
  generate(directory);
  const { applications, migrations } = loadRemoteEnvironment({ directory, system: {} });
  assert.equal(applications.identity.IDENTITY_SIGNING_KEY_B64, 'existing-signing');
  assert.equal(applications.identity.BOOKING_SERVICE_SECRET, 'existing-service-auth');
  assert.equal(applications.booking.BOOKING_SERVICE_SECRET, 'existing-service-auth');
  assert.equal(applications.booking.BOOKING_DATABASE_URL, 'postgres://booking_migrator:owner@db:5432/booking_db');
  assert.equal(applications.payment.SEPAY_SANDBOX_API_TOKEN, 'test$token');
  assert.equal(applications['api-gateway'].PORT, '9080');
  assert.equal(applications.inventory.JWT_ISSUER, 'existing-issuer');
  assert.equal(applications.identity.NODE_EXTRA_CA_CERTS, resolve(directory, 'custom-ca.pem').replaceAll('\\', '/'));
  assert.equal(migrations.payment.PAYMENT_DATABASE_URL, 'postgres://payment_migrator:owner@db:5432/payment_db');
  assert.equal(existsSync(join(directory, 'infra/postgres/.env.dev')), false);
  const topology = readOptionalEnv(join(directory, 'config/dev/.env'));
  assert.equal(topology.COMPOSE_PROJECT_NAME, 'existing-project');
  assert.equal(topology.JWT_ISSUER, undefined);
  assert.equal(topology.BOOKING_SERVICE_SECRET, undefined);
  assert.equal(applications['api-gateway'].COMPOSE_PROJECT_NAME, undefined);
});

test('migrates an old combined file without modifying it or retaining demo account secrets', t => {
  const directory = fixture(t);
  const path = join(directory, '.env.booking-remote');
  const legacy = 'APP_PROFILE=dev\nDEMO_ADMIN_PASSWORD=discard\nIDENTITY_SIGNING_KEY_B64=existing-key\nPAYMENT_MIGRATION_URL=existing-migration\nSEPAY_BANK_NAME="Test Bank #1"\n';
  writeFileSync(path, legacy);
  generate(directory, 'remote');
  assert.equal(readFileSync(path, 'utf8'), legacy);
  const { applications, migrations } = loadRemoteEnvironment({ directory, system: {} });
  assert.equal(applications.identity.IDENTITY_SIGNING_KEY_B64, 'existing-key');
  assert.equal(applications.payment.SEPAY_BANK_NAME, 'Test Bank #1');
  assert.equal(migrations.payment.PAYMENT_DATABASE_URL, 'existing-migration');
  for (const env of Object.values(applications)) assert.equal(env.DEMO_ADMIN_PASSWORD, undefined);
});

test('test profile has complete service envs and repeated preparation preserves all credentials', t => {
  const directory = fixture(t);
  generate(directory, 'test');
  const gateway = join(directory, 'config/test/.env.api-gateway');
  const inventory = join(directory, 'config/test/.env.inventory');
  assert.equal(readOptionalEnv(inventory).IDENTITY_URL, 'http://edge:8081');
  assert.equal(readOptionalEnv(gateway).CORS_ORIGINS, 'http://localhost:5173,http://localhost:18080,http://localhost:3001,http://127.0.0.1:3001');
  const files = ['.env', '.env.postgres', '.env.rabbitmq', ...services.map(name => '.env.' + name)];
  const before = files.map(file => readOptionalEnv(join(directory, 'config/test', file)));
  generate(directory, 'test');
  assert.deepEqual(files.map(file => readOptionalEnv(join(directory, 'config/test', file))), before);
  for (const name of services) {
    assert.deepEqual(Object.keys(readOptionalEnv(join(directory, 'config/test/.env.' + name))).sort(), Object.keys(serviceTemplate(name)).sort());
  }
  assert.equal(readOptionalEnv(join(directory, 'config/test/.env')).CORS_ORIGINS, undefined);
});

test('copied service env starts Node independently without a separate migration URL', t => {
  const directory = fixture(t);
  const env = { ...serviceTemplate('inventory'), PORT: '9382', INVENTORY_DATABASE_URL: 'standalone-db' };
  writeEnv(join(directory, '.env.dev'), env);
  const output = execFileSync(process.execPath, ['--env-file=.env.dev', '-e', 'console.log(JSON.stringify({port:process.env.PORT,db:process.env.INVENTORY_DATABASE_URL,migration:process.env.INVENTORY_MIGRATION_URL}))'], { cwd: directory, env: {}, encoding: 'utf8' });
  assert.deepEqual(JSON.parse(output), { port: '9382', db: 'standalone-db' });
});

test('merges a legacy migration credential into runtime and preserves explicit TLS settings', t => {
  const directory = fixture(t);
  writeEnv(runtimePath(directory, 'inventory'), { ...serviceTemplate('inventory'), INVENTORY_MIGRATION_URL: 'legacy-migration', NODE_EXTRA_CA_CERTS: '' });
  writeEnv(join(directory, 'config/dev/.env'), { REMOTE_CA_FILE: 'shared-ca.pem' });
  generate(directory);
  assert.equal(readOptionalEnv(runtimePath(directory, 'inventory')).INVENTORY_MIGRATION_URL, undefined);
  assert.equal(readOptionalEnv(runtimePath(directory, 'inventory')).INVENTORY_DATABASE_URL, 'legacy-migration');
  assert.equal(existsSync(join(directory, 'apps/inventory/.env.migration')), false);
  assert.equal(readOptionalEnv(runtimePath(directory, 'inventory')).NODE_EXTRA_CA_CERTS, '');
});

test('preparation refuses to discard a foreign service credential', t => {
  const directory = fixture(t);
  const path = runtimePath(directory, 'inventory');
  writeEnv(path, { ...serviceTemplate('inventory'), PAYMENT_DATABASE_URL: 'misplaced-secret' });
  assert.throws(() => generate(directory));
  assert.equal(readOptionalEnv(path).PAYMENT_DATABASE_URL, 'misplaced-secret');
});

test('unified env upgrade refuses to replace a connection with a different database', t => {
  const directory = fixture(t);
  const file = runtimePath(directory, 'booking');
  writeEnv(file, { ...serviceTemplate('booking'), BOOKING_DATABASE_URL: 'postgres://app:pass@db:5432/booking_db' });
  writeEnv(join(directory, 'apps/booking/.env.migration'), { BOOKING_MIGRATION_URL: 'postgres://owner:pass@db:5432/other_db' });
  assert.throws(() => generate(directory));
  assert.equal(readOptionalEnv(file).BOOKING_DATABASE_URL, 'postgres://app:pass@db:5432/booking_db');
  assert.equal(existsSync(join(directory, 'apps/booking/.env.migration')), true);
});

test('fresh profiles provision exactly one account per service and no migration env files', t => {
  const directory = fixture(t);
  generate(directory, 'test');
  const infrastructure = readOptionalEnv(join(directory, 'config/test/.env.postgres'));
  for (const name of databases) {
    const prefix = name.toUpperCase();
    const env = readOptionalEnv(join(directory, 'config/test/.env.' + name));
    const connection = new URL(env[prefix + '_DATABASE_URL']);
    assert.equal(decodeURIComponent(connection.username), infrastructure[prefix + '_DB_USER']);
    assert.equal(decodeURIComponent(connection.password), infrastructure[prefix + '_DB_PASSWORD']);
    assert.equal(infrastructure[prefix + '_MIGRATION_PASSWORD'], undefined);
    assert.equal(existsSync(join(directory, 'config/test/.env.migrate-' + name)), false);
  }
});


test('service-owned dev runner loads custom CA before Node TLS initialization', t => {
  const directory=fixture(t);
  mkdirSync(join(directory,'scripts'));
  mkdirSync(join(directory,'dist'));
  const runner=fileURLToPath(new URL('../../apps/inventory/scripts/run-dev.mjs',import.meta.url));
  writeFileSync(join(directory,'scripts/run-dev.mjs'),readFileSync(runner));
  const certificate=join(directory,'trusted-ca.pem');
  writeFileSync(certificate,rootCertificates[0]);
  writeEnv(join(directory,'.env.dev'),{NODE_EXTRA_CA_CERTS:certificate,INVENTORY_DATABASE_URL:'same-account',PORT:'9382'});
  writeFileSync(join(directory,'dist/main.js'),"const tls=require('node:tls');console.log(JSON.stringify({extra:tls.getCACertificates('extra').length,db:process.env.INVENTORY_DATABASE_URL,port:process.env.PORT}));");
  const output=execFileSync(process.execPath,['scripts/run-dev.mjs','start'],{cwd:directory,encoding:'utf8',env:{}});
  assert.deepEqual(JSON.parse(output),{extra:1,db:'same-account',port:'9382'});
});
