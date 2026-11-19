import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const directory = fileURLToPath(new URL('../', import.meta.url));
const entrypoints = { start: 'dist/main.js', migrate: 'dist/cli/migrate.js', 'create-admin': 'dist/cli/create-admin.js' };
const [command = 'start', ...args] = process.argv.slice(2);
if (!(command in entrypoints)) throw Error('Unknown service command');
// Node reads custom CA certificates before the app starts. Load the service env
// before spawning Node, including NODE_EXTRA_CA_CERTS for TLS database connections.
const values = parseEnv(readFileSync(new URL('../.env.dev', import.meta.url), 'utf8'));
const child = spawn(process.execPath, [entrypoints[command], ...args], {
  cwd: directory,
  env: { ...values, ...process.env },
  stdio: 'inherit',
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.once('error', () => { process.stderr.write('Service command could not start.\n'); process.exitCode = 1; });
child.once('exit', (code, signal) => { process.exitCode = code ?? (signal === 'SIGINT' || signal === 'SIGTERM' ? 0 : 1); });
