import { Inject, Injectable } from '@nestjs/common';
import type {
  IdempotentMutationScope,
  IdempotentResult,
  PaymentUnitOfWorkPort,
  TransactionContext,
} from '../../../application/ports/unit-of-work.port';
import { DATABASE, type Database } from '../../../platform/database';
import { transaction } from '../../../platform/db';
import { idempotent } from '../../../platform/idempotency';
import { sessionOrPool, wrapSqlSession } from './session-context';

@Injectable()
export class PgPaymentUnitOfWorkAdapter implements PaymentUnitOfWorkPort {
  constructor(@Inject(DATABASE) private readonly pool: Database) {}

  runInTransaction<T>(work: (tx: TransactionContext) => Promise<T>): Promise<T> {
    return transaction(this.pool, (db) => work(wrapSqlSession(db)));
  }

  runIdempotent(
    scope: IdempotentMutationScope,
    input: unknown,
    work: (tx: TransactionContext) => Promise<{ status: number; data: unknown }>,
  ): Promise<IdempotentResult> {
    return transaction(this.pool, (db) => {
      const tx = wrapSqlSession(db);
      return idempotent(db, scope, input, () => work(tx));
    });
  }

  async now(tx?: TransactionContext): Promise<Date> {
    return (
      await sessionOrPool(this.pool, tx).query<{ at: Date }>('SELECT clock_timestamp() AS at')
    ).rows[0].at;
  }
}
