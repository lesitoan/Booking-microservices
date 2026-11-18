import { Pool, type PoolClient } from 'pg';
import { connectionUrl, type Service } from './config';

export function poolFor(service: Service, migration = false): Pool {
  const variable = service.toUpperCase() + (migration ? '_MIGRATION_URL' : '_DATABASE_URL');
  const pool = new Pool({
    connectionString: connectionUrl(variable, ['postgres:', 'postgresql:']),
    connectionTimeoutMillis: 2000,
    statement_timeout: 8000,
    idle_in_transaction_session_timeout: 10000,
  });
  pool.on('error', () => process.stderr.write(JSON.stringify({ level: 'error', service, code: 'DATABASE_IDLE_ERROR' }) + '\n'));
  return pool;
}

export async function transaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      broken = true;
    }
    throw error;
  } finally {
    client.release(broken);
  }
}

export function sqlCode(error: unknown): unknown {
  return typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
}
