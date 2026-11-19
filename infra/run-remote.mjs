import { spawn } from 'node:child_process';
import { loadRemoteEnvironment } from './remote-env.mjs';

const { migrations, applications } = loadRemoteEnvironment();

const children = new Set();
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill();
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

function run(file, env, cwd = process.cwd()) {
  const child = spawn(process.execPath, [file], {
    env,
    cwd,
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  children.add(child);
  return new Promise(resolveExit => {
    const finish = code => {
      children.delete(child);
      resolveExit(code);
    };
    child.once('error', () => finish(1));
    child.once('exit', code => finish(code ?? 1));
  });
}

for (const [name, env] of Object.entries(migrations)) {
  const status = await run('dist/cli/migrate.js', env, 'apps/' + name);
  if (status !== 0) { stop(status); break; }
}
if (!stopping) {
  await Promise.all(Object.entries(applications).map(async ([name, env]) => {
    const status = await run('dist/main.js', env, 'apps/' + name);
    if (!stopping) {
      console.error(name + ' exited (' + status + '). Stopping the local backend.');
      stop(status || 1);
    }
  }));
}
