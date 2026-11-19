import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { poolFor, transaction, sqlCode } from '../platform/db';
async function main(): Promise<void> {
  const service = 'inventory';
  const directory = resolve('database/migrations');
  const files = (await readdir(directory)).filter((file) => /^\d{3}_.+\.sql$/.test(file)).sort();
  const pool = poolFor(service, true);
  try {
    const deadline = Date.now() + 60000;
    for (;;) {
      try {
        await pool.query('SELECT 1');
        break;
      } catch (error) {
        if (Date.now() >= deadline) throw error;
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
    await transaction(pool, async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(31724201)');
      await client.query(
        'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz DEFAULT clock_timestamp())',
      );
      await client.query('REVOKE ALL ON TABLE schema_migrations FROM inventory_app');
      const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
      const applied = new Set(rows.map((row) => row.name));
      for (const file of files) {
        if (applied.has(file)) continue;
        await client.query(await readFile(resolve(directory, file), 'utf8'));
        await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [file]);
      }
    });
    console.log('Migrated inventory');
  } finally {
    await pool.end();
  }
}
void main().catch((error) => {
  console.error('Migration failed (' + String(sqlCode(error) ?? 'configuration') + ')');
  process.exitCode = 1;
});
