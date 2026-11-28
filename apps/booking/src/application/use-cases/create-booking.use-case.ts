import { randomUUID } from 'node:crypto';
import { BookingAggregate } from '../../domain/booking';
import { DomainError } from '../../domain/errors';
import type { BookingRepositoryPort } from '../ports/booking-repository.port';
import type { CommandOutboxPort } from '../ports/command-outbox.port';
import type { InventoryPort } from '../ports/inventory.port';
import type { SagaRepositoryPort } from '../ports/saga-repository.port';
import type { IdempotentMutationScope, TransactionContext, UnitOfWorkPort } from '../ports/unit-of-work.port';

export const bookingBasePath = '/api/v1/bookings';

export class CreateBookingUseCase {
  constructor(
    private readonly inventory: InventoryPort,
    private readonly bookings: BookingRepositoryPort,
    private readonly sagas: SagaRepositoryPort,
    private readonly outbox: CommandOutboxPort,
    private readonly uow: UnitOfWorkPort,
  ) {}

  async executeInTx(
    tx: TransactionContext,
    ownerId: string,
    quoteId: string,
    requestId: string,
  ) {
    const started = performance.now();
    const snapshot = await this.inventory.getQuote(quoteId, ownerId, requestId);
    process.stdout.write(
      JSON.stringify({
        level: 'info',
        service: 'booking',
        event: 'QUOTE_DEPENDENCY',
        correlationId: requestId,
        durationMs: Number((performance.now() - started).toFixed(2)),
        outcome: 'OK',
      }) + '\n',
    );
    const id = randomUUID();
    const sagaId = randomUUID();
    const reservationId = randomUUID();
    const attemptId = randomUUID();
    await this.bookings.assertOwnerCanBook(tx, ownerId);
    const at = await this.uow.now(tx);
    const stay = BookingAggregate.validateQuoteForCreation(snapshot, at);
    const deadline = new Date(at.getTime() + 15000);
    const inserted = await this.bookings.insertPendingHold(tx, {
      id,
      ownerId,
      quoteId,
      reservationId,
      roomId: snapshot.roomId,
      attemptId,
      snapshot,
      scheduledCheckInAt: stay.scheduled_check_in_at,
      scheduledCheckOutAt: stay.scheduled_check_out_at,
    });
    if (!inserted) {
      throw new DomainError(409, 'QUOTE_ALREADY_USED', 'The quote already has a booking.');
    }
    await this.sagas.insert(tx, {
      id: sagaId,
      bookingId: id,
      state: 'WAIT_HOLD',
      stepDeadline: deadline,
    });
    const messageId = await this.outbox.enqueue(
      tx,
      'HoldRoom',
      'hold:' + reservationId,
      {
        bookingId: id,
        reservationId,
        quoteId,
        ownerId,
        roomId: snapshot.roomId,
      },
      { correlationId: sagaId, causationId: requestId, deadline: deadline.toISOString() },
    );
    await this.sagas.appendStep(tx, sagaId, 'HoldRoom.v1', messageId);
    return { bookingId: id, state: 'PENDING_HOLD' as const, statusUrl: bookingBasePath + '/' + id };
  }

  async execute(input: { quoteId: string }, context: Omit<IdempotentMutationScope, 'operation'>) {
    const result = await this.uow.runIdempotent(
      { ...context, operation: 'createBooking' },
      input,
      async (tx) => ({
        status: 202,
        data: await this.executeInTx(tx, context.actorId, input.quoteId, context.correlationId),
      }),
    );
    await this.uow.delayBookingResponseIfConfigured(input.quoteId);
    return result;
  }
}
