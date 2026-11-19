import { mkdtempSync, cpSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { runNpm } from './npm-command.mjs';
import { tmpdir } from 'node:os';
const service = process.argv[2];
if (!['identity', 'inventory', 'booking', 'payment', 'api-gateway'].includes(service)) throw Error('Choose a service');
const temporaryRoot = resolve(process.env.STANDALONE_TMP_ROOT ?? tmpdir());
const root = mkdtempSync(join(temporaryRoot, 'booking-standalone-'));
if (!root.startsWith(join(temporaryRoot, 'booking-standalone-'))) throw Error('Unexpected temporary path');
const source = resolve('apps', service), target = join(root, service);
try {
  cpSync(source, target, { recursive: true, filter: entry => !/(?:^|[\\/])(?:node_modules|dist|generated|\.git)(?:[\\/]|$)/.test(entry) && !/(?:^|[\\/])\.env(?:$|\.(?!example$))/.test(entry) });
  for (const args of [['ci', '--no-audit', '--no-fund'], ['run', 'build'], ['run', 'openapi'], ['test']]) {
    const result = runNpm(args, target);
    if (result.status !== 0) throw Error('Standalone ' + service + ' failed');
  }
  console.log('Standalone ' + service + ' passed outside the repository.');
} finally { rmSync(root, { recursive: true, force: true }); }
