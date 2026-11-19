import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { realpathSync, existsSync } from 'node:fs';
export function runNpm(args, cwd) {
  const executable = execFileSync(process.platform === 'win32' ? 'where.exe' : 'which', [process.platform === 'win32' ? 'npm.cmd' : 'npm'], { encoding: 'utf8' }).trim().split(/\r?\n/)[0];
  const cli = process.platform === 'win32' ? join(dirname(executable), 'node_modules/npm/bin/npm-cli.js') : realpathSync(executable);
  if (!existsSync(cli)) throw Error('npm CLI was not found');
  return spawnSync(process.execPath, [cli, ...args], { cwd, stdio: 'inherit' });
}
