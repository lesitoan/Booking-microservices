import type { SagaState } from '../../domain/booking';
import type { SagaProps } from '../../domain/booking-saga';
import type { TransactionContext } from './unit-of-work.port';

export const SAGA_REPOSITORY_PORT = Symbol('SAGA_REPOSITORY_PORT');

export interface SagaRepositoryPort {
  insert(
    tx: TransactionContext,
    record: { id: string; bookingId: string; state: SagaState; stepDeadline: Date },
  ): Promise<void>;
  findByBookingIdForUpdate(tx: TransactionContext, bookingId: string): Promise<SagaProps>;
  findBookingIdBySagaId(tx: TransactionContext, sagaId: string): Promise<string | undefined>;
  appendStep(
    tx: TransactionContext,
    sagaId: string,
    kind: string,
    messageId?: string,
    detail?: Record<string, unknown>,
  ): Promise<void>;
  findExpiredWaitConfirm(limit: number): Promise<{ id: string; booking_id: string }[]>;
  findExpiredActiveSteps(limit: number): Promise<{ booking_id: string }[]>;
}
