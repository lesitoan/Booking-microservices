import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { services } from '../../packages/technical/config';
import { poolFor, transaction, sqlCode } from '../../packages/technical/db';

async function main(): Promise<void> {
  for (const service of services) {
    const directory = resolve('apps', service, 'database', 'migrations');
    const files = (await readdir(directory)).filter(file => /^\d{3}_.+\.sql$/.test(file)).sort();
    const pool = poolFor(service, true);
    try {
      await transaction(pool, async client => {
        await client.query('SELECT pg_advisory_xact_lock(31724201)');
        await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz DEFAULT clock_timestamp())');
        await client.query('REVOKE ALL ON TABLE schema_migrations FROM ' + service + '_app');
        const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
        const applied = new Set(rows.map(row => row.name));
        for (const file of files) {
          if (applied.has(file)) continue;
          await client.query(await readFile(resolve(directory, file), 'utf8'));
          await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [file]);
        }
      });
      process.stdout.write('Migrated ' + service + '\n');
    } finally {
      await pool.end();
    }
  }
}

void main().catch(error => {
  process.stderr.write('Migration failed (' + String(sqlCode(error) ?? 'configuration') + ')\n');
  process.exitCode = 1;
});
