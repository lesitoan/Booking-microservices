// Compatibility command: upgrade all sparse legacy env files without rotating credentials.
import { spawnSync } from 'node:child_process';
const result = spawnSync(process.execPath, ['infra/docker/prepare-env.mjs', 'dev'], { stdio: 'inherit' });
process.exitCode = result.status ?? 1;
