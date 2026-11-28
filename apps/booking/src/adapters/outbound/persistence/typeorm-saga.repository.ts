import { Inject, Injectable } from '@nestjs/common';
import type { SagaRepositoryPort } from '../../../application/ports/saga-repository.port';
import type { TransactionContext } from '../../../application/ports/unit-of-work.port';
import type { SagaState } from '../../../domain/booking';
import type { SagaProps } from '../../../domain/booking-saga';
import { BookingSagaEntity, SagaStepEntity } from '../../../modules/database/entities';
import { DATABASE, type Database } from '../../../platform/database';
import { ormManager } from '../../../platform/typeorm-database';
import { unwrapSqlSession } from './session-context';

@Injectable()
export class TypeOrmSagaRepositoryAdapter implements SagaRepositoryPort {
  constructor(@Inject(DATABASE) private readonly pool: Database) {}

  async insert(
    tx: TransactionContext,
    record: { id: string; bookingId: string; state: SagaState; stepDeadline: Date },
  ): Promise<void> {
    await ormManager(unwrapSqlSession(tx))
      .getRepository(BookingSagaEntity)
      .insert({
        id: record.id,
        booking_id: record.bookingId,
        state: record.state,
        step_deadline: record.stepDeadline,
      });
  }

  findByBookingIdForUpdate(tx: TransactionContext, bookingId: string): Promise<SagaProps> {
    return ormManager(unwrapSqlSession(tx))
      .getRepository(BookingSagaEntity)
      .createQueryBuilder('saga')
      .where('saga.booking_id = :bookingId', { bookingId })
      .setLock('pessimistic_write')
      .getOneOrFail();
  }

  async findBookingIdBySagaId(
    tx: TransactionContext,
    sagaId: string,
  ): Promise<string | undefined> {
    const {
      rows: [relation],
    } = await unwrapSqlSession(tx).query<{ booking_id: string }>(
      'SELECT booking_id FROM booking_sagas WHERE id=$1',
      [sagaId],
    );
    return relation?.booking_id;
  }

  async appendStep(
    tx: TransactionContext,
    sagaId: string,
    kind: string,
    messageId?: string,
    detail: Record<string, unknown> = {},
  ): Promise<void> {
    await ormManager(unwrapSqlSession(tx))
      .getRepository(SagaStepEntity)
      .createQueryBuilder()
      .insert()
      .values({
        saga_id: sagaId,
        kind,
        message_id: messageId ?? null,
        detail,
      })
      .orIgnore()
      .execute();
  }

  async findExpiredWaitConfirm(limit: number): Promise<{ id: string; booking_id: string }[]> {
    const result = await this.pool.query<{ id: string; booking_id: string }>(
      "SELECT id,booking_id FROM booking_sagas WHERE state='WAIT_CONFIRM' AND step_deadline<=clock_timestamp() ORDER BY step_deadline LIMIT $1",
      [limit],
    );
    return result.rows;
  }

  async findExpiredActiveSteps(limit: number): Promise<{ booking_id: string }[]> {
    const result = await this.pool.query<{ booking_id: string }>(
      "SELECT booking_id FROM booking_sagas WHERE state IN ('WAIT_HOLD','WAIT_CUSTOMER_PAYMENT','WAIT_PAYMENT') AND step_deadline <= clock_timestamp() ORDER BY step_deadline LIMIT $1",
      [limit],
    );
    return result.rows;
  }
}
