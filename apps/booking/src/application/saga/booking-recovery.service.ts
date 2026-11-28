import { BookingAggregate } from '../../domain/booking';
import { BookingSagaAggregate, confirmedCancellationReason } from '../../domain/booking-saga';
import { DomainError } from '../../domain/errors';
import type { BookingRepositoryPort } from '../ports/booking-repository.port';
import type { CommandOutboxPort } from '../ports/command-outbox.port';
import type { InventoryPort } from '../ports/inventory.port';
import type { SagaRepositoryPort } from '../ports/saga-repository.port';
import type { IdempotentMutationScope, TransactionContext, UnitOfWorkPort } from '../ports/unit-of-work.port';
import type { BookingCompensationService } from './booking-compensation.service';

export class BookingRecoveryService {
  constructor(
    private readonly bookings: BookingRepositoryPort,
    private readonly sagas: SagaRepositoryPort,
    private readonly inventory: InventoryPort,
    private readonly outbox: CommandOutboxPort,
    private readonly compensation: BookingCompensationService,
    private readonly uow: UnitOfWorkPort,
  ) {}

  private async replayKind(
    tx: TransactionContext,
    saga: BookingSagaAggregate,
    kind: string,
    cause?: string,
  ): Promise<string | undefined> {
    const nowIso = (await this.uow.now(tx)).toISOString();
    const replayed = await this.outbox.replayLatestStepCommand(
      tx,
      saga.props.id,
      kind,
      nowIso,
      cause,
    );
    if (!replayed) return undefined;
    await this.sagas.appendStep(tx, saga.props.id, kind, replayed.messageId, {
      replays: replayed.sourceMessageId,
    });
    return replayed.messageId;
  }

  async recoverInTx(
    tx: TransactionContext,
    booking: BookingAggregate,
    saga: BookingSagaAggregate,
    cause: string,
  ): Promise<string[]> {
    if (booking.props.reason_code === confirmedCancellationReason) {
      const kind = saga.confirmedCancellationReplayKind(booking.props.state);
      const replayed = kind && (await this.replayKind(tx, saga, kind, cause));
      if (replayed) return [replayed];
      throw new DomainError(
        409,
        'INVALID_STATE',
        'There is no cancellation operation to recover.',
      );
    }
    if (saga.props.state === 'WAIT_CONFIRM') {
      saga.props.step_deadline = await this.uow.now(tx);
      return [];
    }
    const ids: string[] = [];
    for (const kind of saga.standardReplayKinds()) {
      const id = await this.replayKind(tx, saga, kind, cause);
      if (id) ids.push(id);
    }
    if (!ids.length || booking.props.state === 'CONFIRMED') {
      throw new DomainError(
        409,
        'INVALID_STATE',
        'There is no operation to recover in this state.',
      );
    }
    return ids;
  }

  adminRecoverSaga(
    sagaId: string,
    input: { expectedVersion: number; reason: string },
    context: Omit<IdempotentMutationScope, 'operation' | 'resource'>,
  ) {
    return this.uow.runIdempotent(
      { ...context, operation: 'recoverSaga', resource: sagaId },
      input,
      async (tx) => {
        const bookingId = await this.sagas.findBookingIdBySagaId(tx, sagaId);
        if (!bookingId) throw new DomainError(404, 'NOT_FOUND', 'Saga not found.');
        const booking = new BookingAggregate(await this.bookings.findById(bookingId, tx, true));
        const saga = new BookingSagaAggregate(
          await this.sagas.findByBookingIdForUpdate(tx, booking.props.id),
        );
        saga.assertExpectedVersion(input.expectedVersion);
        const commandIds = await this.recoverInTx(tx, booking, saga, context.correlationId);
        await this.sagas.appendStep(tx, saga.props.id, 'ADMIN_RECOVER', undefined, {
          reason: input.reason,
          commandIds,
        });
        await this.bookings.recordAudit(tx, {
          actorId: context.actorId,
          sagaId: saga.props.id,
          operation: 'RECOVER',
          reason: input.reason,
          result: 'ACCEPTED',
        });
        await this.bookings.saveBookingAndSaga(tx, booking.props, saga.props);
        return {
          status: 202,
          data: { sagaId: saga.props.id, state: saga.props.state, commandIds },
        };
      },
    );
  }

  async recoverConfirm(bookingId: string, sagaId: string): Promise<void> {
    const current = await this.bookings.findById(bookingId);
    const view = await this.inventory
      .getReservationStatus(current.reservation_id, sagaId)
      .catch(() => undefined);
    await this.uow.runInTransaction(async (tx) => {
      const booking = new BookingAggregate(await this.bookings.findById(bookingId, tx, true));
      const saga = new BookingSagaAggregate(
        await this.sagas.findByBookingIdForUpdate(tx, bookingId),
      );
      const at = await this.uow.now(tx);
      if (
        saga.props.state !== 'WAIT_CONFIRM' ||
        !saga.props.step_deadline ||
        saga.props.step_deadline > at
      ) {
        return;
      }
      const matches =
        view?.bookingId === booking.props.id &&
        view.reservationId === booking.props.reservation_id &&
        view.roomId === booking.props.room_id &&
        view.version >= (booking.props.reservation_version ?? 0);
      if (
        matches &&
        view.reservation?.state === 'CONFIRMED' &&
        view.reservation.confirmedAt &&
        booking.props.allocation_id
      ) {
        booking.confirm(new Date(view.reservation.confirmedAt), view.version);
        saga.markCompleted();
        await this.sagas.appendStep(tx, saga.props.id, 'INVENTORY_CONFIRM_RECONCILED', undefined, {
          version: view.version,
        });
      } else if (matches && view.intentStatus === 'CLOSED') {
        await this.compensation.compensate(tx, booking, saga, 'CONFIRM_REJECTED');
      } else {
        if (matches) await this.replayKind(tx, saga, 'ConfirmReservation.v1');
        saga.props.step_deadline = new Date(at.getTime() + 3000);
      }
      await this.bookings.saveBookingAndSaga(tx, booking.props, saga.props);
    });
  }

  async sweepExpiredSagas(): Promise<void> {
    const confirmations = await this.sagas.findExpiredWaitConfirm(4);
    await Promise.allSettled(
      confirmations.map((item) => this.recoverConfirm(item.booking_id, item.id)),
    );
    const expiredSteps = await this.sagas.findExpiredActiveSteps(30);
    for (const { booking_id } of expiredSteps) {
      await this.uow.runInTransaction(async (tx) => {
        const booking = new BookingAggregate(await this.bookings.findById(booking_id, tx, true));
        const saga = new BookingSagaAggregate(
          await this.sagas.findByBookingIdForUpdate(tx, booking_id),
        );
        if (!saga.canExpireOnWatchdog(await this.uow.now(tx))) return;
        await this.compensation.compensate(tx, booking, saga, saga.watchdogTimeoutReason());
        await this.bookings.saveBookingAndSaga(tx, booking.props, saga.props);
      });
    }
  }
}
