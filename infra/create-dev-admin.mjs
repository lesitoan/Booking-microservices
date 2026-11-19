import { spawnSync } from 'node:child_process';
import { loadRemoteEnvironment } from './remote-env.mjs';

const { identityAdmin } = loadRemoteEnvironment();
const result = spawnSync(process.execPath, ['dist/apps/identity/src/entrypoints/create-admin.js', ...process.argv.slice(2)], {
  env: identityAdmin,
  stdio: 'inherit',
});
process.exitCode = result.status ?? 1;
