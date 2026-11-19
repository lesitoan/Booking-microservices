import { spawn } from 'node:child_process';
import { accessSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { createRemoteEnvironment } from './remote-env.mjs';

const envPath = resolve('.env.booking-remote');
const settings = parseEnv(readFileSync(envPath, 'utf8'));
if (settings.APP_PROFILE !== 'dev') throw new Error('Use the remote dev environment.');
const caFile = settings.REMOTE_CA_FILE ? resolve(settings.REMOTE_CA_FILE) :
  (settings.NODE_EXTRA_CA_CERTS ?? process.env.NODE_EXTRA_CA_CERTS);
if (settings.REMOTE_CA_FILE) accessSync(caFile);
const { migration, applications } = createRemoteEnvironment(settings, process.env, caFile);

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
