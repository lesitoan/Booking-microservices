import type { Database, QueryResult, SqlSession } from './database';
import { connectionUrl } from './config';

export interface PrismaSqlClient {
  $queryRawUnsafe<T = unknown>(sql: string, ...values: any[]): Promise<T>;
  $executeRawUnsafe(sql: string, ...values: any[]): Promise<number>;
}
class PrismaSession implements SqlSession {
  constructor(readonly sql: PrismaSqlClient) {}
  async query<Row>(statement: string, parameters: unknown[] = []): Promise<QueryResult<Row>> {
    // All statement text is owned by the app; request values are bound separately.
    const returnsRows = /^\s*(SELECT|WITH)\b/i.test(statement) || /\bRETURNING\b/i.test(statement);
    const voidLock = /^\s*SELECT pg_advisory_xact_lock\(/i.test(statement);
    if (returnsRows && !voidLock) {
      const rows = await this.sql.$queryRawUnsafe<Row[]>(
        statement,
        ...parameters.map((value) => value ?? null),
      );
      return { rows, rowCount: rows.length };
    }
    return { rows: [], rowCount: await this.sql.$executeRawUnsafe(statement, ...parameters) };
  }
}
export class PrismaDatabase extends PrismaSession implements Database {
  constructor(
    client: PrismaSqlClient,
    private readonly inTransaction: <T>(
      work: (client: PrismaSqlClient) => Promise<T>,
    ) => Promise<T>,
  ) {
    super(client);
  }
  transaction<T>(work: (session: SqlSession) => Promise<T>): Promise<T> {
    return this.inTransaction((client) => work(new PrismaSession(client)));
  }
}
export const prismaTransactionOptions = { maxWait: 2000, timeout: 10000 };
export function prismaPoolOptions(service: 'identity' | 'payment') {
  return {
    connectionString: connectionUrl(service.toUpperCase() + '_DATABASE_URL', [
      'postgres:',
      'postgresql:',
    ]),
    max: 10,
    connectionTimeoutMillis: 2000,
    statement_timeout: 8000,
    idle_in_transaction_session_timeout: 10000,
  };
}

export function prismaSqlClient(session: SqlSession): PrismaSqlClient {
  if (!(session instanceof PrismaSession)) throw new Error('A Prisma session is required');
  return session.sql;
}
