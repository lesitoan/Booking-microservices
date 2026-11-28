import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { StayOperationsUseCase } from '../../application/use-cases/stay-operations.use-case';
import type {
  adminCancelConfirmed,
  adminDecideCancellation,
  requestConfirmedCancellation,
  stayAdminSearch,
} from '../../contracts/booking';
import type { MutationContext } from '../../platform/idempotency';

@Injectable()
export class StayOperationsService {
  constructor(private readonly stays: StayOperationsUseCase) {}

  request(
    id: string,
    input: z.infer<typeof requestConfirmedCancellation>,
    context: MutationContext,
  ) {
    return this.stays.requestCancellation(id, input, context);
  }

  decide(
    id: string,
    cancellationId: string,
    input: z.infer<typeof adminDecideCancellation>,
    context: MutationContext,
  ) {
    return this.stays.decideCancellation(id, cancellationId, input, context);
  }

  cancel(id: string, input: z.infer<typeof adminCancelConfirmed>, context: MutationContext) {
    return this.stays.adminCancelConfirmed(id, input, context);
  }

  record(
    id: string,
    operation: 'CHECK_IN' | 'CHECK_OUT',
    context: MutationContext,
    input?: { code: string },
  ) {
    return this.stays.recordFrontDesk(id, operation, context, input);
  }

  list(query: z.infer<typeof stayAdminSearch>) {
    return this.stays.listAdminStays(query);
  }

  calendarStatus(bookingIds: string[]) {
    return this.stays.calendarStatus(bookingIds);
  }

  updateAccountGate(ownerId: string, version: number, blocked: boolean) {
    return this.stays.updateAccountGate(ownerId, version, blocked);
  }
}
