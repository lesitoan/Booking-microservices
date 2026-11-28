const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

function files(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory() ? (e.name === 'generated' ? [] : files(path.join(dir, e.name))) : [path.join(dir, e.name)],
    );
}

function importsOf(source) {
  return [...source.matchAll(/(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g)].map(
    (m) => m[1],
  );
}

test('source imports stay inside this service and respect domain/application dependency rules', () => {
  const root = path.resolve('src');
  const allowedAppLayers = new Set(['domain', 'application', 'contracts']);

  for (const file of files(root).filter((p) => p.endsWith('.ts'))) {
    const source = fs.readFileSync(file, 'utf8');
    const relLayer = path.relative(root, file).split(path.sep)[0];

    for (const spec of importsOf(source)) {
      if (spec.startsWith('.')) {
        const target = path.resolve(path.dirname(file), spec);
        assert.ok(target.startsWith(root + path.sep), file + ' imports outside the service: ' + spec);
        const targetLayer = path.relative(root, target).split(path.sep)[0];
        if (relLayer === 'domain') {
          assert.equal(targetLayer, 'domain', `${file} (domain) cannot import ${targetLayer}`);
        } else if (relLayer === 'application') {
          assert.ok(
            allowedAppLayers.has(targetLayer),
            `${file} (application) cannot import ${targetLayer}`,
          );
        }
      } else if (relLayer === 'domain' || relLayer === 'application') {
        assert.ok(
          !spec.startsWith('@nestjs/') &&
            spec !== 'typeorm' &&
            !spec.startsWith('@prisma/') &&
            spec !== 'pg' &&
            spec !== 'amqplib',
          `${file} (${relLayer}) cannot import infrastructure package ${spec}`,
        );
      }
    }
  }
});
