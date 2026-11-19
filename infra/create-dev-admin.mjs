import { spawnSync } from 'node:child_process';
import { loadRemoteEnvironment } from './remote-env.mjs';

const { identityAdmin } = loadRemoteEnvironment();
const result = spawnSync(process.execPath, ['dist/cli/create-admin.js', ...process.argv.slice(2)], {
  cwd: 'apps/identity',
  env: identityAdmin,
  cwd: 'apps/identity',
  stdio: 'inherit',
});
process.exitCode = result.status ?? 1;
