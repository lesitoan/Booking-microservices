import { backendKeys, migrationKeys } from './env-files.mjs';

const ports = { identity: 8081, inventory: 8082, booking: 8083, payment: 8084 };
const systemKeys = new Set([
  'PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR', 'HOME',
  'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'LANG', 'LC_ALL', 'TZ', 'NODE_ENV',
]);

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
  for (const [name, keys] of Object.entries(backendKeys)) {
    const gateway = name === 'api-gateway';
    const upstreams = gateway || name === 'booking' ? addresses : { IDENTITY_URL: addresses.IDENTITY_URL };
    applications[name] = {
      ...shared,
      ...tls,
      ...upstreams,
      ...pick(source, keys),
      ...pick(source, name === 'identity' || name === 'booking' ? ['BOOKING_SERVICE_SECRET'] : []),
      PORT: String(gateway ? Number(settings.GATEWAY_PORT || 8080) : ports[name]),
    };
  }
  return { migration: { ...runtime, ...tls, ...pick(source, migrationKeys) }, applications };
}
