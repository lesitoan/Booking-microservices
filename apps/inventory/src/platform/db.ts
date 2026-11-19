import { Pool, type PoolClient } from 'pg';
import type { Database, SqlSession } from './database';
import { connectionUrl, type Service } from './config';

export function poolFor(service: Service, migration = false): Pool {
  const variable = service.toUpperCase() + (migration ? '_MIGRATION_URL' : '_DATABASE_URL');
  const pool = new Pool({
    connectionString: connectionUrl(variable, ['postgres:', 'postgresql:']),
    connectionTimeoutMillis: 2000,
    statement_timeout: 8000,
    idle_in_transaction_session_timeout: 10000,
  });
  pool.on('error', () =>
    process.stderr.write(
      JSON.stringify({ level: 'error', service, code: 'DATABASE_IDLE_ERROR' }) + '\n',
    ),
  );
  return pool;
}

export function transaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T>;
export function transaction<T>(
  pool: Database,
  work: (client: SqlSession) => Promise<T>,
): Promise<T>;
export async function transaction<T>(
  pool: Pool | Database,
  work: (client: any) => Promise<T>,
): Promise<T> {
  if ('transaction' in pool) return pool.transaction(work);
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
  if (typeof error !== 'object' || error === null) return undefined;
  const candidate = error as { code?: string; meta?: { code?: string }; driverError?: unknown };
  if (candidate.driverError) return sqlCode(candidate.driverError);
  if (candidate.code === 'P2002') return '23505';
  if (candidate.code === 'P2010') return candidate.meta?.code;
  return candidate.code;
}
