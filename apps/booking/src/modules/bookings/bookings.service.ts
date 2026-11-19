import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import type {
  bookingSearch,
  cancellation,
  createBooking,
} from '../../contracts/booking';
import { transaction } from '../../platform/db';
import { idempotent, type MutationContext } from '../../platform/idempotency';
import { delayBookingResponse } from '../../platform/faults';
import { BookingWorkflowService } from '../workflow/booking-workflow.service';


@Injectable()
export class BookingsService {
  constructor(private readonly bookings: BookingWorkflowService) {}

  async create(input: z.infer<typeof createBooking>, context: MutationContext) {
    const result = await transaction(this.bookings.pool, (db) =>
      idempotent(
        db,
        {
          ...context,
          operation: 'createBooking',
        },
        input,
        async () => ({
          status: 202,
          data: await this.bookings.create(
            db,
            context.actorId,
            input.quoteId,
            context.correlationId,
          ),
        }),
      ),
    );
    await delayBookingResponse(this.bookings.pool, input.quoteId);
    return result;
  }
  pay(id: string, input: Record<string, never>, context: MutationContext) {
    return transaction(this.bookings.pool, (db) =>
      idempotent(
        db,
        {
          ...context,
          operation: 'payBooking',
          resource: id,
        },
        input,
        async () => ({
          status: 202,
          data: await this.bookings.pay(db, id, context.actorId, context.correlationId),
        }),
      ),
    );
  }
  cancel(id: string, input: z.infer<typeof cancellation>, context: MutationContext) {
    return transaction(this.bookings.pool, (db) =>
      idempotent(
        db,
        {
          ...context,
          operation: 'cancelBooking',
          resource: id,
        },
        input,
        async () => ({
          status: 202,
          data: await this.bookings.cancel(
            db,
            id,
            context.actorId,
            input.reason,
            context.correlationId,
          ),
        }),
      ),
    );
  }
  list(owner: string, query: z.infer<typeof bookingSearch>) {
    return this.bookings.list(owner, query);
  }
  detail(id: string, owner?: string) {
    return this.bookings.detail(id, owner);
  }
}
