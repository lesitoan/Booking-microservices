import { spawn } from 'node:child_process';
import { loadRemoteEnvironment } from './remote-env.mjs';

const { migration, applications } = loadRemoteEnvironment();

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

function run(file, env) {
  const child = spawn(process.execPath, [file], {
    env,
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

const migrated = await run('dist/infra/postgres/migrate.js', migration);
if (migrated !== 0) stop(migrated);
if (!stopping) {
  await Promise.all(Object.entries(applications).map(async ([name, env]) => {
    const status = await run('dist/apps/' + name + '/src/bootstrap/main.js', env);
    if (!stopping) {
      console.error(name + ' exited (' + status + '). Stopping the local backend.');
      stop(status || 1);
    }
  }));
}
