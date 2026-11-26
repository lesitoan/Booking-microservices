import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { upstreamFor } = require('../dist/modules/routing/routes.js');
const read = file => JSON.parse(readFileSync(new URL('../docs/' + file, import.meta.url), 'utf8'));
const source = read('health.openapi.json');
const document = {
  ...source,
  info: { ...source.info, description: 'Public HTTP contract. Imported service specifications are versioned JSON snapshots; no service source is imported.' },
  paths: {},
  components: {},
};

function namespace(value, owner) {
  if (Array.isArray(value)) return value.map(child => namespace(child, owner));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => {
    if (key === '$ref' && typeof child === 'string' && child.startsWith('#/components/')) {
      const [, , category, name, ...suffix] = child.split('/');
      return [key, ['#', 'components', category, owner + '_' + name, ...suffix].join('/')];
    }
    if (key === 'security' && Array.isArray(child)) return [key, child.map(rule => Object.fromEntries(Object.entries(rule).map(([name, scopes]) => [owner + '_' + name, scopes])))];
    return [key, namespace(child, owner)];
  }));
}

function add(owner, serviceDocument, health = false) {
  for (const [category, entries] of Object.entries(serviceDocument.components ?? {})) {
    const target = document.components[category] ??= {};
    for (const [name, value] of Object.entries(entries)) target[owner + '_' + name] = namespace(value, owner);
  }
  for (const [path, methods] of Object.entries(serviceDocument.paths)) {
    if (!health && (path.startsWith('/internal/') || path.startsWith('/health/'))) continue;
    for (const [method, operation] of Object.entries(methods)) {
      const sample = path.replace(/\{[^}]+\}/g, '11111111-1111-4111-8111-111111111111');
      if (!health && upstreamFor(method.toUpperCase(), sample) !== owner) throw Error('Gateway does not expose ' + owner + ': ' + method + ' ' + path);
      const target = document.paths[path] ??= {};
      if (target[method]) throw Error('Duplicate operation: ' + method + ' ' + path);
      target[method] = { ...namespace(operation, owner), 'x-service-owner': owner };
    }
  }
}

add('gateway', source, true);
for (const owner of ['identity', 'inventory', 'booking', 'payment']) add(owner, read('upstreams/' + owner + '.openapi.json'));
mkdirSync(new URL('../docs/', import.meta.url), { recursive: true });
writeFileSync(new URL('../docs/openapi.json', import.meta.url), JSON.stringify(document, null, 2) + '\n');
console.log('Generated Gateway public OpenAPI from service JSON snapshots.');
