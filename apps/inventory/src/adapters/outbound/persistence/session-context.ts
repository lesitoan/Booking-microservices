import type { TransactionContext } from '../../../application/ports/unit-of-work.port';
import type { Database, SqlSession } from '../../../platform/database';

type WrappedTx = TransactionContext & { readonly session: SqlSession };

export function wrapSqlSession(session: SqlSession): TransactionContext {
  return { session } as WrappedTx;
}

export function unwrapSqlSession(tx: TransactionContext): SqlSession {
  const candidate = tx as Partial<WrappedTx>;
  if (!candidate?.session) {
    throw new Error('Invalid transaction context');
  }
  return candidate.session;
}

export function sessionOrPool(pool: Database, tx?: TransactionContext): Database | SqlSession {
  return tx ? unwrapSqlSession(tx) : pool;
}
