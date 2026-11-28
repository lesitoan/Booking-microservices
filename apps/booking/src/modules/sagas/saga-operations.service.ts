import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { BookingRecoveryService } from '../../application/saga/booking-recovery.service';
import type { adminRecover, adminSagaSearch } from '../../contracts/booking';
import type { MutationContext } from '../../platform/idempotency';
import { SagaRepository } from './sagas.repository';

@Injectable()
export class SagaOperationsService {
  constructor(
    private readonly recovery: BookingRecoveryService,
    private readonly sagas: SagaRepository,
  ) {}

  list(query: z.infer<typeof adminSagaSearch>) {
    return this.sagas.list(query);
  }

  detail(id: string) {
    return this.sagas.detail(id);
  }

  recover(resource: string, input: z.infer<typeof adminRecover>, context: MutationContext) {
    return this.recovery.adminRecoverSaga(resource, input, context);
  }
}
