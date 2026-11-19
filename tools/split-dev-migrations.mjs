import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { formatEnv } from '../infra/env-files.mjs';
const legacy = 'infra/postgres/.env.dev';
if (existsSync(legacy)) {
  const settings = parseEnv(readFileSync(legacy, 'utf8'));
  for (const name of ['identity', 'inventory', 'booking', 'payment']) {
    const file = 'apps/' + name + '/.env.migration', key = name.toUpperCase() + '_MIGRATION_URL';
    if (!existsSync(file)) writeFileSync(file, formatEnv([[key, settings[key] ?? '']]), { mode: 0o600, flag: 'wx' });
  }
  console.log('Service migration environments are ready.');
}
