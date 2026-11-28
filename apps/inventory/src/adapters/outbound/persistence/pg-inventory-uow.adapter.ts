import { Inject, Injectable } from '@nestjs/common';
import type {
  InventoryUnitOfWorkPort,
  TransactionContext,
} from '../../../application/ports/unit-of-work.port';
import { databaseTime } from '../../../modules/catalog/catalog.repository';
import { DATABASE, type Database } from '../../../platform/database';
import { transaction } from '../../../platform/db';
import { paused } from '../../../platform/faults';
import { sessionOrPool, wrapSqlSession } from './session-context';

@Injectable()
export class PgInventoryUnitOfWorkAdapter implements InventoryUnitOfWorkPort {
  constructor(@Inject(DATABASE) private readonly pool: Database) {}

  runInTransaction<T>(work: (tx: TransactionContext) => Promise<T>): Promise<T> {
    return transaction(this.pool, (db) => work(wrapSqlSession(db)));
  }

  async now(tx?: TransactionContext): Promise<Date> {
    return (
      await sessionOrPool(this.pool, tx).query<{ value: Date }>(
        'SELECT clock_timestamp() AS value',
      )
    ).rows[0].value;
  }

  databaseTime(tx?: TransactionContext): Promise<{ now: Date; today: string }> {
    return databaseTime(sessionOrPool(this.pool, tx));
  }

  isExpiryPaused(roomId: string): Promise<boolean> {
    return paused(this.pool, 'PAUSE_EXPIRY', 'ReservationExpired.v1', roomId);
  }
}
