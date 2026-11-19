import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import type { adminRecover, adminSagaSearch } from '../../contracts/booking';
import { transaction } from '../../platform/db';
import { ApiError } from '../../platform/http';
import { idempotent, type MutationContext } from '../../platform/idempotency';
import { BookingWorkflowService } from '../workflow/booking-workflow.service';
import { readBooking, readSaga, save, step } from '../workflow/bookings.repository';
import { SagaRepository } from './sagas.repository';

const missing = () => new ApiError(404, 'NOT_FOUND', 'Saga not found.');

@Injectable()
export class SagaOperationsService {
  constructor(
    private readonly bookings: BookingWorkflowService,
    private readonly sagas: SagaRepository,
  ) {}
  list(query: z.infer<typeof adminSagaSearch>) {
    return this.sagas.list(query);
  }
  detail(id: string) {
    return this.sagas.detail(id);
  }
  recover(resource: string, input: z.infer<typeof adminRecover>, context: MutationContext) {
    const { key, correlationId } = context;
    return transaction(this.bookings.pool, (db) =>
      idempotent(
        db,
        {
          actorId: context.actorId,
          operation: 'recoverSaga',
          resource,
          key,
          correlationId,
        },
        input,
        async () => {
          const {
            rows: [relation],
          } = await db.query<{ booking_id: string }>(
            'SELECT booking_id FROM booking_sagas WHERE id=$1',
            [resource],
          );
          if (!relation) throw missing();
          const booking = await readBooking(db, relation.booking_id, true);
          const saga = await readSaga(db, booking.id);
          if (saga.version !== input.expectedVersion)
            throw new ApiError(409, 'VERSION_CONFLICT', 'Saga version has changed.');
          const commandIds = await this.bookings.recover(db, booking, saga, correlationId);
          await step(db, saga.id, 'ADMIN_RECOVER', undefined, { reason: input.reason, commandIds });
          await db.query(
            "INSERT INTO booking_audit(actor_id,saga_id,operation,reason,result) VALUES ($1,$2,'RECOVER',$3,'ACCEPTED')",
            [context.actorId, saga.id, input.reason],
          );
          await save(db, booking, saga);
          return { status: 202, data: { sagaId: saga.id, state: saga.state, commandIds } };
        },
      ),
    );
  }
}
