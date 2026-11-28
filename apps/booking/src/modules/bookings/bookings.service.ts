import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { CancelBookingUseCase } from '../../application/use-cases/cancel-booking.use-case';
import { CreateBookingUseCase } from '../../application/use-cases/create-booking.use-case';
import { PayBookingUseCase } from '../../application/use-cases/pay-booking.use-case';
import { QueryBookingsUseCase } from '../../application/use-cases/query-bookings.use-case';
import type { bookingSearch, cancellation, createBooking } from '../../contracts/booking';
import type { MutationContext } from '../../platform/idempotency';

@Injectable()
export class BookingsService {
  constructor(
    private readonly createBooking: CreateBookingUseCase,
    private readonly payBooking: PayBookingUseCase,
    private readonly cancelBooking: CancelBookingUseCase,
    private readonly queryBookings: QueryBookingsUseCase,
  ) {}

  create(input: z.infer<typeof createBooking>, context: MutationContext) {
    return this.createBooking.execute(input, context);
  }

  pay(id: string, input: Record<string, never>, context: MutationContext) {
    return this.payBooking.execute(id, input, context);
  }

  cancel(id: string, input: z.infer<typeof cancellation>, context: MutationContext) {
    return this.cancelBooking.execute(id, input, context);
  }

  list(owner: string, query: z.infer<typeof bookingSearch>) {
    return this.queryBookings.list(owner, query);
  }

  detail(id: string, owner?: string) {
    return this.queryBookings.detail(id, owner);
  }
}
