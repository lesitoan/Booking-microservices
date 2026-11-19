import { resolve } from 'node:path';
import { runNpm } from './npm-command.mjs';
const services = ['identity', 'inventory', 'booking', 'payment', 'api-gateway'];
const [action = 'build', selected] = process.argv.slice(2);
if (selected && !services.includes(selected)) throw Error('Unknown service');
if (!['install', 'build', 'typecheck', 'test'].includes(action)) throw Error('Use install, build, typecheck or test');
for (const service of selected ? [selected] : services) {
  console.log('\n' + action + ' ' + service);
  const result = runNpm(action === 'install' ? ['ci', '--no-audit', '--no-fund'] : ['run', action], resolve('apps', service));
  if (result.status !== 0) process.exit(result.status ?? 1);
}
