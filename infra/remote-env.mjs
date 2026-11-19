const ports = { identity: 8081, inventory: 8082, booking: 8083, payment: 8084 };
const systemKeys = new Set([
  'PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR', 'HOME',
  'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'LANG', 'LC_ALL', 'TZ', 'NODE_ENV',
]);

const serviceKeys = {
  identity: [
    'IDENTITY_DATABASE_URL', 'IDENTITY_SIGNING_KEY_B64', 'BOOKING_SERVICE_SECRET',
    'DEMO_ADMIN_EMAIL', 'DEMO_ADMIN_PASSWORD', 'DEMO_CUSTOMER_EMAIL', 'DEMO_CUSTOMER_PASSWORD',
  ],
  inventory: ['INVENTORY_DATABASE_URL', 'INVENTORY_BROKER_URL'],
  booking: ['BOOKING_DATABASE_URL', 'BOOKING_BROKER_URL', 'BOOKING_SERVICE_SECRET'],
  payment: [
    'PAYMENT_DATABASE_URL', 'PAYMENT_BROKER_URL', 'PAYMENT_ADAPTER', 'SEPAY_WEBHOOK_KEY',
    'SEPAY_SANDBOX_API_TOKEN', 'SEPAY_BANK_CODE', 'SEPAY_BANK_ACCOUNT_ID', 'SEPAY_BANK_NAME',
    'SEPAY_ACCOUNT_NUMBER', 'TEST_WEBHOOK_KEY',
  ],
  'api-gateway': ['GATEWAY_STANDARD_RATE'],
};

function pick(source, keys) {
  return Object.fromEntries(keys.filter(key => source[key] !== undefined).map(key => [key, source[key]]));
}

export function createRemoteEnvironment(settings, system, caFile) {
  const source = { ...system, ...settings };
  const runtime = Object.fromEntries(Object.entries(system).filter(([key]) => systemKeys.has(key.toUpperCase())));
  const tls = caFile ? { NODE_EXTRA_CA_CERTS: caFile } : {};
  const addresses = Object.fromEntries(Object.entries(ports).map(([name, port]) => [
    name.toUpperCase() + '_URL', 'http://127.0.0.1:' + port,
  ]));
  const shared = { ...runtime, ...pick(source, ['APP_PROFILE', 'CORS_ORIGINS', 'JWT_ISSUER']), HTTP_BIND_HOST: '127.0.0.1' };
  const applications = {};
  for (const [name, keys] of Object.entries(serviceKeys)) {
    const gateway = name === 'api-gateway';
    const upstreams = gateway || name === 'booking' ? addresses : { IDENTITY_URL: addresses.IDENTITY_URL };
    applications[name] = {
      ...shared,
      ...tls,
      ...upstreams,
      ...pick(source, keys),
      PORT: String(gateway ? Number(settings.GATEWAY_PORT || 8080) : ports[name]),
    };
  }
  const migrationKeys = Object.keys(ports).map(name => name.toUpperCase() + '_MIGRATION_URL');
  return { migration: { ...runtime, ...tls, ...pick(source, migrationKeys) }, applications };
}
