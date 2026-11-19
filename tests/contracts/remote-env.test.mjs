import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { devEnvGroups, readEnvFiles } from '../../infra/env-files.mjs';
import { createRemoteEnvironment } from '../../infra/remote-env.mjs';

test('remote services receive only their configuration and shared settings', () => {
  const settings = {
    APP_PROFILE: 'dev',
    CORS_ORIGINS: 'http://localhost:5173',
    JWT_ISSUER: 'test-issuer',
    GATEWAY_PORT: '9080',
    IDENTITY_URL: 'http://ignored.example.test',
    IDENTITY_DATABASE_URL: 'identity-app',
    INVENTORY_DATABASE_URL: 'inventory-app',
    BOOKING_DATABASE_URL: 'booking-app',
    PAYMENT_DATABASE_URL: 'payment-app',
    IDENTITY_MIGRATION_URL: 'identity-migration',
    INVENTORY_MIGRATION_URL: 'inventory-migration',
    BOOKING_MIGRATION_URL: 'booking-migration',
    PAYMENT_MIGRATION_URL: 'payment-migration',
    INVENTORY_BROKER_URL: 'inventory-broker',
    BOOKING_BROKER_URL: 'booking-broker',
    PAYMENT_BROKER_URL: 'payment-broker',
    BOOKING_SERVICE_SECRET: 'service-auth',
    IDENTITY_SIGNING_KEY_B64: 'jwt-signing',
    DEMO_ADMIN_PASSWORD: 'demo-password',
    SEPAY_SANDBOX_API_TOKEN: 'sandbox-token',
  };
  const system = {
    Path: 'system-path',
    IDENTITY_DATABASE_URL: 'shell-identity-app',
    SEPAY_WEBHOOK_KEY: 'shell-webhook-key',
    UNRELATED_SECRET: 'not-for-launcher-children',
  };

  const { applications, migration } = createRemoteEnvironment(settings, system, 'test-ca.pem');
  const serviceVariables = /_(DATABASE_URL|BROKER_URL|MIGRATION_URL|SECRET|PASSWORD)$|^SEPAY_|^IDENTITY_SIGNING_KEY_B64$/;
  const scoped = env => Object.fromEntries(Object.entries(env).filter(([name]) => serviceVariables.test(name)));
  assert.deepEqual(scoped(applications.identity), {
    IDENTITY_DATABASE_URL: 'identity-app', IDENTITY_SIGNING_KEY_B64: 'jwt-signing',
    BOOKING_SERVICE_SECRET: 'service-auth',
  });
  assert.deepEqual(scoped(applications.inventory), {
    INVENTORY_DATABASE_URL: 'inventory-app', INVENTORY_BROKER_URL: 'inventory-broker',
  });
  assert.deepEqual(scoped(applications.booking), {
    BOOKING_DATABASE_URL: 'booking-app', BOOKING_BROKER_URL: 'booking-broker', BOOKING_SERVICE_SECRET: 'service-auth',
  });
  assert.deepEqual(scoped(applications.payment), {
    PAYMENT_DATABASE_URL: 'payment-app', PAYMENT_BROKER_URL: 'payment-broker',
    SEPAY_SANDBOX_API_TOKEN: 'sandbox-token', SEPAY_WEBHOOK_KEY: 'shell-webhook-key',
  });
  assert.deepEqual(scoped(applications['api-gateway']), {});
  assert.deepEqual(migration, {
    Path: 'system-path', NODE_EXTRA_CA_CERTS: 'test-ca.pem',
    IDENTITY_MIGRATION_URL: 'identity-migration', INVENTORY_MIGRATION_URL: 'inventory-migration',
    BOOKING_MIGRATION_URL: 'booking-migration', PAYMENT_MIGRATION_URL: 'payment-migration',
  });

  for (const env of Object.values(applications)) {
    assert.equal(env.UNRELATED_SECRET, undefined);
    assert.equal(env.Path, 'system-path');
    assert.equal(env.IDENTITY_URL, 'http://127.0.0.1:8081');
    assert.equal(env.HTTP_BIND_HOST, '127.0.0.1');
    assert.equal(env.NODE_EXTRA_CA_CERTS, 'test-ca.pem');
  }
  assert.equal(applications.booking.INVENTORY_URL, 'http://127.0.0.1:8082');
  assert.equal(applications.booking.PAYMENT_URL, 'http://127.0.0.1:8084');
  assert.equal(applications['api-gateway'].PORT, '9080');
  assert.equal(applications['api-gateway'].BOOKING_URL, 'http://127.0.0.1:8083');
});

test('moves existing remote configuration into the app dev files', t => {
  const directory = mkdtempSync(join(tmpdir(), 'booking-env-'));
  t.after(() => rmSync(directory, { recursive: true }));
  const generator = fileURLToPath(new URL('../../infra/docker/prepare-env.mjs', import.meta.url));
  const legacy = [
    'APP_PROFILE=dev',
    'DEMO_ADMIN_EMAIL=admin@example.test',
    'DEMO_ADMIN_PASSWORD=test-admin-password',
    'DEMO_CUSTOMER_EMAIL=customer@example.test',
    'DEMO_CUSTOMER_PASSWORD=test-customer-password',
    'IDENTITY_SIGNING_KEY_B64=existing-jwt-signing',
    'PAYMENT_DATABASE_URL=existing-db',
    'PAYMENT_MIGRATION_URL=existing-migration',
    "SEPAY_BANK_NAME='Test Bank #1'",
    "SEPAY_SANDBOX_API_TOKEN='test$token'",
  ].join('\n');
  writeFileSync(join(directory, '.env.booking-remote'), legacy);
  execFileSync(process.execPath, [generator, 'remote'], { cwd: directory });

  const settings = readEnvFiles(devEnvGroups, directory);
  assert.equal(Object.keys(settings).some(key => key.startsWith('DEMO_')), false);
  assert.equal(settings.IDENTITY_SIGNING_KEY_B64, 'existing-jwt-signing');
  assert.equal(settings.SEPAY_BANK_NAME, 'Test Bank #1');
  const { applications, migration } = createRemoteEnvironment(settings, {});
  assert.equal(applications.payment.PAYMENT_DATABASE_URL, 'existing-db');
  assert.equal(applications.payment.SEPAY_SANDBOX_API_TOKEN, 'test$token');
  assert.equal(applications.identity.SEPAY_SANDBOX_API_TOKEN, undefined);
  assert.equal(migration.PAYMENT_MIGRATION_URL, 'existing-migration');
  assert.equal(readFileSync(join(directory, '.env.booking-remote'), 'utf8'), legacy);

  writeFileSync(join(directory, 'apps', 'booking', '.env.dev'), 'SEPAY_SANDBOX_API_TOKEN=misplaced\n');
  assert.throws(() => readEnvFiles(devEnvGroups, directory), /SEPAY_SANDBOX_API_TOKEN does not belong/);
});
