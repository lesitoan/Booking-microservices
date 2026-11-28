import { randomUUID } from 'node:crypto';
import { BookingAggregate } from '../../domain/booking';
import { BookingSagaAggregate } from '../../domain/booking-saga';
import { DomainError } from '../../domain/errors';
import type { BookingRepositoryPort, StayAdminView } from '../ports/booking-repository.port';
import type { CancellationRepositoryPort } from '../ports/cancellation-repository.port';
import type { SagaRepositoryPort } from '../ports/saga-repository.port';
import type { IdempotentMutationScope, TransactionContext, UnitOfWorkPort } from '../ports/unit-of-work.port';
import type { BookingCompensationService } from '../saga/booking-compensation.service';

type MutationActorContext = Omit<IdempotentMutationScope, 'operation' | 'resource'>;

export class StayOperationsUseCase {
  constructor(
    private readonly bookings: BookingRepositoryPort,
    private readonly sagas: SagaRepositoryPort,
    private readonly cancellations: CancellationRepositoryPort,
    private readonly compensation: BookingCompensationService,
    private readonly uow: UnitOfWorkPort,
  ) {}

  private mutate(
    id: string,
    operation: string,
    input: unknown,
    context: MutationActorContext,
    work: (tx: TransactionContext, booking: BookingAggregate) => Promise<unknown>,
  ) {
    return this.uow.runIdempotent(
      { ...context, operation, resource: id },
      input,
      async (tx) => ({
        status: 200,
        data: await work(tx, new BookingAggregate(await this.bookings.findById(id, tx, true))),
      }),
    );
  }

  requestCancellation(
    id: string,
    input: { reason?: string; expectedRefundPercent: 80 | 100 },
    context: MutationActorContext,
  ) {
    return this.mutate(id, 'requestBookingCancellation', input, context, async (tx, booking) => {
      booking.assertOwnedBy(context.actorId);
      const latest = await this.cancellations.findLatest(id, tx);
      const at = await this.uow.now(tx);
      const { percent, refundAmount } = booking.evaluateCustomerConfirmedCancellation(
        at,
        input.expectedRefundPercent,
        latest?.status === 'PENDING',
      );
      const cancellationId = randomUUID();
      await this.cancellations.insertCustomerRequest(tx, {
        id: cancellationId,
        bookingId: id,
        requestedBy: context.actorId,
        requestedAt: at,
        reason: input.reason ?? null,
        refundPercent: percent,
        refundAmount,
      });
      return { bookingId: id, cancellationId };
    });
  }

  decideCancellation(
    id: string,
    cancellationId: string,
    input: { decision: 'APPROVE' | 'REJECT'; reason?: string },
    context: MutationActorContext,
  ) {
    return this.mutate(
      id,
      'decideBookingCancellation',
      { cancellationId, ...input },
      context,
      async (tx, booking) => {
        const request = await this.cancellations.findLatest(id, tx);
        if (
          request?.id !== cancellationId ||
          request.status !== 'PENDING' ||
          booking.props.state !== 'CONFIRMED' ||
          booking.props.checked_in_at
        ) {
          throw new DomainError(
            409,
            'INVALID_STATE',
            'This booking does not allow the requested operation.',
          );
        }
        const saga = new BookingSagaAggregate(await this.sagas.findByBookingIdForUpdate(tx, id));
        const status = input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
        await this.cancellations.updateDecision(
          tx,
          cancellationId,
          status,
          context.actorId,
          input.reason ?? null,
        );
        await this.bookings.recordAudit(tx, {
          actorId: context.actorId,
          sagaId: saga.props.id,
          operation: 'DECIDE_CANCELLATION',
          reason: input.reason ?? 'CUSTOMER_REQUEST',
          result: status,
        });
        if (status === 'APPROVED') {
          await this.compensation.startConfirmedCancellation(
            tx,
            booking,
            saga,
            cancellationId,
            context.correlationId,
          );
        }
        return { bookingId: id, cancellationId };
      },
    );
  }

  adminCancelConfirmed(
    id: string,
    input: { reason: string; refundPercent: 0 | 80 | 100 },
    context: MutationActorContext,
  ) {
    return this.mutate(id, 'adminCancelConfirmedBooking', input, context, async (tx, booking) => {
      const latest = await this.cancellations.findLatest(id, tx);
      const refundAmount = booking.assertAdminConfirmedCancellable(
        input.refundPercent,
        latest?.status === 'PENDING',
      );
      const cancellationId = randomUUID();
      const at = await this.uow.now(tx);
      const saga = new BookingSagaAggregate(await this.sagas.findByBookingIdForUpdate(tx, id));
      await this.cancellations.insertAdminApproved(tx, {
        id: cancellationId,
        bookingId: id,
        actorId: context.actorId,
        at,
        reason: input.reason,
        refundPercent: input.refundPercent,
        refundAmount,
      });
      await this.bookings.recordAudit(tx, {
        actorId: context.actorId,
        sagaId: saga.props.id,
        operation: 'CANCEL_CONFIRMED_BOOKING',
        reason: input.reason,
        result: 'APPROVED',
      });
      await this.compensation.startConfirmedCancellation(
        tx,
        booking,
        saga,
        cancellationId,
        context.correlationId,
      );
      return { bookingId: id, cancellationId };
    });
  }

  recordFrontDesk(
    id: string,
    operation: 'CHECK_IN' | 'CHECK_OUT',
    context: MutationActorContext,
    input?: { code: string },
  ) {
    return this.mutate(id, operation, input ?? {}, context, async (tx, booking) => {
      const at = await this.uow.now(tx);
      if (operation === 'CHECK_IN') {
        const latest = await this.cancellations.findLatest(id, tx);
        booking.assertCanCheckIn(at, input?.code, latest?.status === 'PENDING');
      } else {
        booking.assertCanCheckOut();
      }
      await this.bookings.recordFrontDeskOperation(tx, id, operation, at);
      const saga = await this.sagas.findByBookingIdForUpdate(tx, id);
      await this.bookings.recordAudit(tx, {
        actorId: context.actorId,
        sagaId: saga.id,
        operation,
        reason: 'FRONT_DESK',
        result: 'RECORDED',
      });
      return { bookingId: id };
    });
  }

  async listAdminStays(query: { view: StayAdminView; page: number; pageSize: number }) {
    return this.uow.runInTransaction(async (tx) => {
      const { items, total } = await this.bookings.listAdminStays(tx, query);
      return {
        items: items.map((row) => new BookingAggregate(row).projectOverview()),
        total,
        page: query.page,
        pageSize: query.pageSize,
      };
    });
  }

  calendarStatus(bookingIds: string[]) {
    return this.bookings.readCalendarStatuses(bookingIds);
  }

  updateAccountGate(ownerId: string, version: number, blocked: boolean) {
    return this.uow.runInTransaction((tx) =>
      this.bookings.setOwnerGate(tx, ownerId, version, blocked),
    );
  }
}
