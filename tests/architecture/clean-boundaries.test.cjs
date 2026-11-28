const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const allServices = ['identity', 'inventory', 'booking', 'payment', 'api-gateway'];
const domainServices = ['identity', 'inventory', 'booking', 'payment'];
const cleanLayeredServices = ['inventory', 'booking', 'payment'];

function listTsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'generated' ? [] : listTsFiles(fullPath);
    }
    return entry.name.endsWith('.ts') ? [fullPath] : [];
  });
}

function extractImports(source) {
  const specs = [];
  const staticImport = /(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  const dynamicImport = /(?:import|require)\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const match of source.matchAll(staticImport)) specs.push(match[1]);
  for (const match of source.matchAll(dynamicImport)) specs.push(match[1]);
  return specs;
}

function resolveInternalTs(fromFile, spec) {
  const candidateBase = path.resolve(path.dirname(fromFile), spec);
  if (fs.existsSync(candidateBase + '.ts')) return candidateBase + '.ts';
  const indexCandidate = path.join(candidateBase, 'index.ts');
  if (fs.existsSync(indexCandidate)) return indexCandidate;
  return candidateBase;
}

function layerOf(serviceSrcRoot, filePath) {
  const rel = path.relative(serviceSrcRoot, filePath).split(path.sep);
  return rel[0];
}

test('domain layer is pure and independent of frameworks, ORMs, platform, and environment', () => {
  const forbiddenPackages = [
    '@nestjs/',
    'typeorm',
    '@prisma/',
    'pg',
    'amqplib',
    'express',
    'zod',
  ];
  for (const service of domainServices) {
    const srcRoot = path.resolve('apps', service, 'src');
    const domainDir = path.join(srcRoot, 'domain');
    const domainFiles = listTsFiles(domainDir);
    assert.ok(domainFiles.length > 0, `${service}: expected domain files`);
    for (const file of domainFiles) {
      const source = fs.readFileSync(file, 'utf8');
      assert.ok(
        !source.includes('process.env'),
        `${file}: domain must not read process.env directly`,
      );
      for (const spec of extractImports(source)) {
        if (spec.startsWith('.')) {
          const target = resolveInternalTs(file, spec);
          const targetLayer = layerOf(srcRoot, target);
          assert.equal(
            targetLayer,
            'domain',
            `${file} (${service}/domain) must not depend on ${targetLayer} (${spec})`,
          );
        } else {
          for (const pkg of forbiddenPackages) {
            assert.ok(
              !spec.startsWith(pkg) && spec !== pkg,
              `${file} (${service}/domain) must not import ${spec}`,
            );
          }
        }
      }
    }
  }
});

test('application layer depends only on domain, ports/application, and pure contracts', () => {
  const forbiddenExternal = [
    '@nestjs/',
    'typeorm',
    '@prisma/',
    'pg',
    'amqplib',
    'express',
  ];
  const allowedInternalLayers = new Set(['domain', 'application', 'contracts']);

  for (const service of cleanLayeredServices) {
    const srcRoot = path.resolve('apps', service, 'src');
    const appDir = path.join(srcRoot, 'application');
    assert.ok(fs.existsSync(path.join(appDir, 'ports')), `${service}: missing application/ports`);
    assert.ok(
      fs.existsSync(path.join(appDir, 'use-cases')),
      `${service}: missing application/use-cases`,
    );
    const appFiles = listTsFiles(appDir);
    assert.ok(appFiles.length >= 4, `${service}: expected ports and use-cases in application/`);

    for (const file of appFiles) {
      const source = fs.readFileSync(file, 'utf8');
      assert.ok(
        !source.includes('process.env'),
        `${file}: application layer must not read process.env`,
      );
      for (const spec of extractImports(source)) {
        if (spec.startsWith('.')) {
          const target = resolveInternalTs(file, spec);
          const targetLayer = layerOf(srcRoot, target);
          assert.ok(
            allowedInternalLayers.has(targetLayer),
            `${file} (${service}/application) must not import ${targetLayer} (${spec})`,
          );
        } else {
          for (const pkg of forbiddenExternal) {
            assert.ok(
              !spec.startsWith(pkg) && spec !== pkg,
              `${file} (${service}/application) must not import ${spec}`,
            );
          }
        }
      }
    }
  }
});

test('inbound HTTP controllers stay thin and never touch ORM, SQL, or messaging directly', () => {
  const sqlStatementPattern = /\b(SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b/i;

  for (const service of allServices) {
    const srcRoot = path.resolve('apps', service, 'src');
    const controllers = listTsFiles(srcRoot).filter((f) => f.endsWith('.controller.ts'));
    assert.ok(controllers.length > 0, `${service}: expected at least one controller`);

    for (const file of controllers) {
      const source = fs.readFileSync(file, 'utf8');
      assert.ok(!sqlStatementPattern.test(source), `${file}: controller must not embed SQL`);
      for (const spec of extractImports(source)) {
        assert.ok(
          !['typeorm', 'pg', 'amqplib'].includes(spec) && !spec.startsWith('@prisma/'),
          `${file}: controller must not import infrastructure package ${spec}`,
        );
        if (spec.startsWith('.')) {
          assert.ok(
            !spec.endsWith('.repository') &&
              !spec.includes('/adapters/outbound/') &&
              !spec.endsWith('/platform/db') &&
              !spec.endsWith('/platform/typeorm-database') &&
              !spec.endsWith('/platform/prisma-database') &&
              !spec.endsWith('/platform/messaging'),
            `${file}: controller must not import persistence/messaging adapter ${spec}`,
          );
        }
      }
    }
  }
});

test('clean architecture core layers (domain, application, adapters) have no circular dependencies', () => {
  for (const service of cleanLayeredServices) {
    const srcRoot = path.resolve('apps', service, 'src');
    const trackedDirs = ['domain', 'application', 'adapters'].map((d) => path.join(srcRoot, d));
    const files = trackedDirs.flatMap(listTsFiles);
    const fileSet = new Set(files);
    const graph = new Map();

    for (const file of files) {
      const edges = [];
      for (const spec of extractImports(fs.readFileSync(file, 'utf8'))) {
        if (!spec.startsWith('.')) continue;
        const resolved = resolveInternalTs(file, spec);
        if (fileSet.has(resolved)) edges.push(resolved);
      }
      graph.set(file, edges);
    }

    const state = new Map();
    function dfs(node, trail) {
      state.set(node, 'VISITING');
      for (const next of graph.get(node) ?? []) {
        if (state.get(next) === 'VISITING') {
          const cycle = [...trail, next].map((p) => path.relative(srcRoot, p)).join(' -> ');
          assert.fail(`${service}: circular dependency detected: ${cycle}`);
        }
        if (!state.has(next)) dfs(next, [...trail, next]);
      }
      state.set(node, 'DONE');
    }

    for (const file of files) {
      if (!state.has(file)) dfs(file, [file]);
    }
  }
});
