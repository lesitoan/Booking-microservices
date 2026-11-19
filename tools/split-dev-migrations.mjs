// Compatibility command: merge legacy migration env into each service .env.dev.
import { spawnSync } from 'node:child_process';
const result = spawnSync(process.execPath, ['infra/docker/prepare-env.mjs', 'dev'], { stdio: 'inherit' });
process.exitCode = result.status ?? 1;
