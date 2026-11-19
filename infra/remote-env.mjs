import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { databases, services, validateServiceEnvironment } from './env-files.mjs';

const systemKeys = new Set([
  'PATH', 'PATHEXT', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR', 'HOME',
  'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'LANG', 'LC_ALL', 'TZ', 'NODE_ENV',
]);

export function loadServiceEnvironment(name, { directory = '.', system = process.env } = {}) {
  const file = '.env.dev';
  const values = validateServiceEnvironment(name, parseEnv(readFileSync(join(directory, 'apps', name, file), 'utf8')));
  const environment = Object.fromEntries(Object.entries(system).filter(([key]) => systemKeys.has(key.toUpperCase())));
  for (const [key, value] of Object.entries(values)) {
    // Match node --env-file: an explicitly exported variable wins over the file.
    environment[key] = system[key] ?? value;
  }
  return environment;
}

export function loadMigrationEnvironment(name, options = {}) {
  if (!databases.includes(name)) throw Error('Unknown database service');
  const runtime = loadServiceEnvironment(name, options);
  return Object.fromEntries(Object.entries(runtime).filter(([key]) =>
    systemKeys.has(key.toUpperCase()) || [name.toUpperCase() + '_DATABASE_URL', 'NODE_EXTRA_CA_CERTS'].includes(key)));
}

export function loadRemoteEnvironment(options = {}) {
  return {
    applications: Object.fromEntries(services.map(name => [name, loadServiceEnvironment(name, options)])),
    migrations: Object.fromEntries(databases.map(name => [name, loadMigrationEnvironment(name, options)])),
  };
}

export function loadIdentityAdminEnvironment(options = {}) {
  const runtime = loadServiceEnvironment('identity', options);
  return Object.fromEntries(Object.entries(runtime).filter(([key]) =>
    systemKeys.has(key.toUpperCase()) || ['IDENTITY_DATABASE_URL', 'NODE_EXTRA_CA_CERTS'].includes(key)));
}
