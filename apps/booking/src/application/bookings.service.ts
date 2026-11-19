import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import type {
  bookingSearch,
  cancellation,
  createBooking,
} from '../../../../packages/contracts/booking';
import { transaction } from '../../../../packages/technical/db';
import { idempotent, type MutationContext } from '../../../../packages/technical/idempotency';
import { delayBookingResponse } from '../../../../packages/technical/faults';
import { Bookings } from '../data/bookings';

@Injectable()
export class BookingsService {
  constructor(private readonly bookings: Bookings) {}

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
