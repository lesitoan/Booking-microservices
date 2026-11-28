import { Inject, Injectable } from '@nestjs/common';
import type {
  IdempotentMutationScope,
  IdempotentResult,
  TransactionContext,
  UnitOfWorkPort,
} from '../../../application/ports/unit-of-work.port';
import { DATABASE, type Database } from '../../../platform/database';
import { transaction } from '../../../platform/db';
import { delayBookingResponse } from '../../../platform/faults';
import { idempotent } from '../../../platform/idempotency';
import { sessionOrPool, wrapSqlSession } from './session-context';

@Injectable()
export class PgUnitOfWorkAdapter implements UnitOfWorkPort {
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
    const executor = sessionOrPool(this.pool, tx);
    return (await executor.query<{ now: Date }>('SELECT clock_timestamp() AS now')).rows[0].now;
  }

  delayBookingResponseIfConfigured(quoteId: string): Promise<void> {
    return delayBookingResponse(this.pool, quoteId);
  }
}
