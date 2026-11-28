import { BookingAggregate } from '../../domain/booking';
import { BookingSagaAggregate } from '../../domain/booking-saga';
import type { BookingRepositoryPort } from '../ports/booking-repository.port';
import type { CommandOutboxPort } from '../ports/command-outbox.port';
import type { SagaRepositoryPort } from '../ports/saga-repository.port';
import type { IdempotentMutationScope, TransactionContext, UnitOfWorkPort } from '../ports/unit-of-work.port';

export class PayBookingUseCase {
  constructor(
    private readonly bookings: BookingRepositoryPort,
    private readonly sagas: SagaRepositoryPort,
    private readonly outbox: CommandOutboxPort,
    private readonly uow: UnitOfWorkPort,
  ) {}

  async executeInTx(tx: TransactionContext, id: string, ownerId: string, correlationId: string) {
    const booking = new BookingAggregate(await this.bookings.findById(id, tx, true));
    booking.assertOwnedBy(ownerId);
    const saga = new BookingSagaAggregate(await this.sagas.findByBookingIdForUpdate(tx, id));
    const { alreadyProcessing, holdExpiresIso } = booking.beginPaymentProcessing(
      await this.uow.now(tx),
    );
    if (!alreadyProcessing && holdExpiresIso) {
      saga.markWaitPayment();
      const messageId = await this.outbox.enqueue(
        tx,
        'PreparePayment',
        'prepare:' + booking.props.attempt_id,
        {
          bookingId: booking.props.id,
          attemptId: booking.props.attempt_id,
          ownerId,
          amount: booking.props.snapshot.totalAmount,
          currency: 'VND',
          reservationId: booking.props.reservation_id,
          holdExpiresAt: holdExpiresIso,
        },
        { correlationId: saga.props.id, causationId: correlationId, deadline: holdExpiresIso },
      );
      await this.sagas.appendStep(tx, saga.props.id, 'PreparePayment.v1', messageId);
      await this.bookings.saveBookingAndSaga(tx, booking.props, saga.props);
    }
    return {
      bookingId: id,
      state: 'PAYMENT_PROCESSING' as const,
      attemptId: booking.props.attempt_id,
      statusUrl: '/api/v1/payments/' + booking.props.attempt_id,
    };
  }

  execute(
    id: string,
    input: Record<string, never>,
    context: Omit<IdempotentMutationScope, 'operation' | 'resource'>,
  ) {
    return this.uow.runIdempotent(
      { ...context, operation: 'payBooking', resource: id },
      input,
      async (tx) => ({
        status: 202,
        data: await this.executeInTx(tx, id, context.actorId, context.correlationId),
      }),
    );
  }
}
