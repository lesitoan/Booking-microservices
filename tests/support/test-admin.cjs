const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');

function createTestAdmin() {
  if (process.env.APP_PROFILE !== 'test') throw Error('An isolated test profile is required.');
  const email = 'test-admin-' + randomUUID() + '@example.test';
  const result = execFileSync('docker', [
    'compose', '--env-file', 'config/test/.env', 'exec', '-T', 'identity', 'node',
    'dist/apps/identity/src/entrypoints/create-admin.js', email, 'Test Admin',
  ], { encoding: 'utf8' });
  return JSON.parse(result);
}

module.exports = { createTestAdmin };
