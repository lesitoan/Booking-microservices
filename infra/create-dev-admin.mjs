import { spawnSync } from 'node:child_process';
import { loadIdentityAdminEnvironment } from './remote-env.mjs';

const result = spawnSync(process.execPath, ['dist/cli/create-admin.js', ...process.argv.slice(2)], {
  cwd: 'apps/identity',
  env: loadIdentityAdminEnvironment(),
  stdio: 'inherit',
});
process.exitCode = result.status ?? 1;
