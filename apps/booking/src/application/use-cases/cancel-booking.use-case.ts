import { BookingAggregate } from '../../domain/booking';
import { BookingSagaAggregate } from '../../domain/booking-saga';
import type { BookingRepositoryPort } from '../ports/booking-repository.port';
import type { SagaRepositoryPort } from '../ports/saga-repository.port';
import type { IdempotentMutationScope, TransactionContext, UnitOfWorkPort } from '../ports/unit-of-work.port';
import type { BookingCompensationService } from '../saga/booking-compensation.service';
import { bookingBasePath } from './create-booking.use-case';

export class CancelBookingUseCase {
  constructor(
    private readonly bookings: BookingRepositoryPort,
    private readonly sagas: SagaRepositoryPort,
    private readonly compensation: BookingCompensationService,
    private readonly uow: UnitOfWorkPort,
  ) {}

  async executeInTx(
    tx: TransactionContext,
    id: string,
    ownerId: string,
    reason: string | undefined,
    correlationId: string,
  ) {
    const booking = new BookingAggregate(await this.bookings.findById(id, tx, true));
    booking.assertOwnedBy(ownerId);
    const saga = new BookingSagaAggregate(await this.sagas.findByBookingIdForUpdate(tx, id));
    booking.assertCustomerCancellableBeforeConfirm();
    await this.compensation.compensate(tx, booking, saga, 'CUSTOMER_CANCELLED', correlationId);
    await this.sagas.appendStep(tx, saga.props.id, 'CUSTOMER_CANCELLED', undefined, { reason });
    await this.bookings.saveBookingAndSaga(tx, booking.props, saga.props);
    return { bookingId: id, state: 'CANCELLING' as const, statusUrl: bookingBasePath + '/' + id };
  }

  execute(
    id: string,
    input: { reason?: string },
    context: Omit<IdempotentMutationScope, 'operation' | 'resource'>,
  ) {
    return this.uow.runIdempotent(
      { ...context, operation: 'cancelBooking', resource: id },
      input,
      async (tx) => ({
        status: 202,
        data: await this.executeInTx(tx, id, context.actorId, input.reason, context.correlationId),
      }),
    );
  }
}
