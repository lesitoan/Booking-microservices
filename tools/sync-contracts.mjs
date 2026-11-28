import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { runNpm } from './npm-command.mjs';

const services = ['identity', 'inventory', 'booking', 'payment', 'api-gateway'];
for (const service of services) {
  const buildRes = runNpm(['run', 'build'], resolve('apps', service));
  if (buildRes.status !== 0) process.exit(buildRes.status ?? 1);
}

const openApiGen = runNpm(['run', 'openapi'], resolve('.'));
if (openApiGen.status !== 0) process.exit(openApiGen.status ?? 1);

const gatewaySpec = resolve('apps/api-gateway/docs/openapi.json');
const webSnapshot = resolve('apps/web/contracts/gateway.openapi.json');
copyFileSync(gatewaySpec, webSnapshot);

if (existsSync(resolve('apps/web/node_modules'))) {
  const webGen = runNpm(['run', 'api:generate'], resolve('apps/web'));
  if (webGen.status !== 0) process.exit(webGen.status ?? 1);
}
console.log('Synchronized backend OpenAPI specs, Gateway upstreams, and Web contract snapshot.');
