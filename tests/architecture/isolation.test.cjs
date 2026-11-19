const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const services = ['identity', 'inventory', 'booking', 'payment', 'api-gateway'];
test('each service owns a standalone build context and has no workspace dependency', () => {
  for (const service of services) {
const base = 'apps/' + service + '/'; const pkg = JSON.parse(fs.readFileSync(base + 'package.json', 'utf8'));
    for (const file of ['package-lock.json', 'Dockerfile', 'tsconfig.json', '.env.example']) assert.ok(fs.existsSync(base + file), base + file);
    assert.ok(!JSON.stringify(pkg).includes('workspace:'));
    const docker = fs.readFileSync(base + 'Dockerfile', 'utf8'); assert.ok(!docker.includes('COPY ../')); assert.ok(!docker.includes('COPY apps/'));
    const tsconfig = JSON.parse(fs.readFileSync(base + 'tsconfig.json', 'utf8')); assert.equal(tsconfig.compilerOptions.rootDir, 'src');
  }
});
test('system has one Compose file and each application uses its own image and context', () => {
  assert.deepEqual(fs.readdirSync('.').filter(name => /^compose.*\.ya?ml$/.test(name)), ['compose.yaml']);
  const compose = fs.readFileSync('compose.yaml', 'utf8');
  for (const service of services) { assert.ok(compose.includes('context: ./apps/' + service)); assert.ok(compose.includes('image: booking-' + service + ':')); }
  assert.ok(!compose.includes('booking-backend:'));
});

test('runtime and migration jobs use the same service env and database URL',()=>{
  const compose=fs.readFileSync('compose.yaml','utf8');
  for(const service of ['identity','inventory','booking','payment']){
    const prefix=service.toUpperCase();
    assert.equal(compose.includes(prefix+'_MIGRATION_ENV_FILE'),false);
    assert.equal((compose.match(new RegExp(prefix+'_ENV_FILE','g'))||[]).length,2);
    const pkg=JSON.parse(fs.readFileSync('apps/'+service+'/package.json','utf8'));
    assert.equal(pkg.scripts['migrate:dev'],'node scripts/run-dev.mjs migrate');
    assert.equal(fs.existsSync('apps/'+service+'/.env.migration.example'),false);
    assert.equal(fs.readFileSync('apps/'+service+'/src/platform/db.ts','utf8').includes('_MIGRATION_URL'),false);
  }
});
