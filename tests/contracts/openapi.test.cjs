const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { test } = require('node:test');
const { upstreamFor } = require('../../apps/api-gateway/dist/modules/routing/routes');
const services = ['identity', 'inventory', 'booking', 'payment'];
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));

function verifyReferences(document) {
  const ids = new Set();
  function visit(value) {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!value || typeof value !== 'object') return;
    if (value.$ref) {
      assert.ok(value.$ref.startsWith('#/'), 'Only local references are expected');
      let target = document;
      for (const segment of value.$ref.slice(2).split('/')) target = target?.[segment.replaceAll('~1', '/').replaceAll('~0', '~')];
      assert.ok(target, 'Unresolved reference: ' + value.$ref);
    }
    for (const child of Object.values(value)) visit(child);
  }
  visit(document);
  for (const operations of Object.values(document.paths)) {
    for (const operation of Object.values(operations)) {
      assert.ok(!ids.has(operation.operationId), operation.operationId);
      ids.add(operation.operationId);
      for (const rule of operation.security ?? []) {
        for (const name of Object.keys(rule)) assert.ok(document.components.securitySchemes[name], name);
      }
    }
  }
  return ids.size;
}

test('each service owns a complete OpenAPI and Gateway exposes only allowlisted public operations', () => {
  assert.equal(fs.existsSync('contracts'), false, 'No shared contracts source at root');
  const gateway = read('apps/api-gateway/docs/openapi.json');
  assert.equal(verifyReferences(gateway), 59);
  assert.deepEqual(
    read('apps/web/contracts/gateway.openapi.json'),
    gateway,
    'Frontend gateway.openapi.json snapshot must stay synchronized with apps/api-gateway/docs/openapi.json',
  );
  assert.ok(
    fs.existsSync('apps/web/src/types/api.generated.d.ts'),
    'Frontend generated OpenAPI types must exist',
  );
  const generatedTypes = fs.readFileSync('apps/web/src/types/api.generated.d.ts', 'utf8');
  for (const endpoint of Object.keys(gateway.paths)) {
    assert.ok(
      endpoint.startsWith('/api/v1/') ||
        endpoint === '/webhooks/sepay' ||
        endpoint.startsWith('/health/'),
      'Public Gateway contract must enforce explicit v1 versioning: ' + endpoint,
    );
    assert.ok(
      generatedTypes.includes('"' + endpoint + '"') || generatedTypes.includes("'" + endpoint + "'"),
      'Generated frontend types are out of sync with Gateway endpoint: ' + endpoint,
    );
  }
  const union = new Set();
  for (const service of services) {
    const own = read('apps/' + service + '/docs/openapi.json');
    verifyReferences(own);
    assert.deepEqual(read('apps/api-gateway/docs/upstreams/' + service + '.openapi.json'), own, 'Gateway snapshot must match the exported service artifact');
    for (const [endpoint, methods] of Object.entries(own.paths)) {
      for (const [method, operation] of Object.entries(methods)) {
        union.add(method + ' ' + endpoint);
        const sample = endpoint.replace(/\{[^}]+\}/g, '11111111-1111-4111-8111-111111111111');
        if (endpoint.startsWith('/health/')) continue;
        if (endpoint.startsWith('/internal/')) {
          assert.ok(endpoint.startsWith('/internal/v1/' + service + '/'));
          assert.equal(gateway.paths[endpoint], undefined);
        } else {
          assert.equal(upstreamFor(method.toUpperCase(), sample), service);
          assert.equal(gateway.paths[endpoint][method].operationId, operation.operationId);
          assert.equal(gateway.paths[endpoint][method]['x-service-owner'], service);
        }
      }
    }
  }
  assert.equal(union.size, 65);
});

test('documentation generators do not depend on repository working directory or root contracts', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'booking-openapi-'));
  t.after(() => {
    assert.ok(directory.startsWith(path.join(os.tmpdir(), 'booking-openapi-')));
    fs.rmdirSync(directory);
  });
  for (const service of [...services, 'api-gateway']) {
    const file = 'apps/' + service + '/docs/openapi.json';
    const before = fs.readFileSync(file, 'utf8');
    execFileSync(process.execPath, [path.resolve('apps', service, 'scripts/generate-openapi.mjs')], { cwd: directory, stdio: 'pipe' });
    assert.equal(fs.readFileSync(file, 'utf8'), before, 'Generation must be deterministic: ' + service);
    const generator = fs.readFileSync('apps/' + service + '/scripts/generate-openapi.mjs', 'utf8');
    for (const match of generator.matchAll(/(?:from\s+|require\()['"](\.[^'"]+)['"]/g)) {
      const resolved = path.resolve('apps', service, 'scripts', match[1]);
      assert.ok(resolved.startsWith(path.resolve('apps', service) + path.sep), 'Generator must import only its own service');
    }
  }
});
