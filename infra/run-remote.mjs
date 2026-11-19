import { spawn } from 'node:child_process';
import { accessSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

const envPath = resolve('.env.booking-remote');
const apps = { identity: 8081, inventory: 8082, booking: 8083, payment: 8084 };
const settings = parseEnv(readFileSync(envPath, 'utf8'));
if (settings.APP_PROFILE !== 'dev') throw new Error('Use the remote dev environment.');
const env = { ...process.env, ...settings, HTTP_BIND_HOST: '127.0.0.1' };
if (settings.REMOTE_CA_FILE) {
  env.NODE_EXTRA_CA_CERTS = resolve(settings.REMOTE_CA_FILE);
  accessSync(env.NODE_EXTRA_CA_CERTS);
}
for (const [app, port] of Object.entries(apps)) {
  env[app.toUpperCase() + '_URL'] = 'http://127.0.0.1:' + port;
}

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

function run(file, port) {
  const child = spawn(process.execPath, [file], {
    env: { ...env, ...(port ? { PORT: String(port) } : {}) },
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

const migrated = await run('dist/infra/postgres/migrate.js');
if (migrated !== 0) stop(migrated);
if (!stopping) {
  const processes = { ...apps, 'api-gateway': Number(settings.GATEWAY_PORT || 8080) };
  await Promise.all(Object.entries(processes).map(async ([name, port]) => {
    const status = await run('dist/apps/' + name + '/src/bootstrap/main.js', port);
    if (!stopping) {
      console.error(name + ' exited (' + status + '). Stopping the local backend.');
      stop(status || 1);
    }
  }));
}
