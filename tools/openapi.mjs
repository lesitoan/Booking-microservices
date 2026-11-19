import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { runNpm } from './npm-command.mjs';

const services = ['identity', 'inventory', 'booking', 'payment'];
for (const service of services) {
  const result = runNpm(['run', 'openapi'], resolve('apps', service));
  if (result.status !== 0) process.exit(result.status ?? 1);
}
const snapshots = resolve('apps/api-gateway/docs/upstreams');
mkdirSync(snapshots, { recursive: true });
for (const service of services) copyFileSync(resolve('apps', service, 'docs/openapi.json'), resolve(snapshots, service + '.openapi.json'));
const result = runNpm(['run', 'openapi'], resolve('apps/api-gateway'));
process.exitCode = result.status ?? 1;
