import type { Message } from '../../contracts/events/messages';
import { DomainError } from '../../domain/errors';
import { ReservationAggregate, sameReservationIdentity } from '../../domain/reservation';
import type { InventoryOutboxPort } from '../ports/inventory-outbox.port';
import type { ReservationRepositoryPort } from '../ports/reservation-repository.port';
import type { InventoryUnitOfWorkPort, TransactionContext } from '../ports/unit-of-work.port';

export class HandleReservationCommandUseCase {
  constructor(
    private readonly reservations: ReservationRepositoryPort,
    private readonly outbox: InventoryOutboxPort,
    private readonly uow: InventoryUnitOfWorkPort,
  ) {}

  async handle(tx: TransactionContext, message: Message): Promise<string[]> {
    switch (message.type) {
      case 'HoldRoom.v1':
        return [await this.hold(tx, message)];
      case 'ConfirmReservation.v1':
        return [await this.confirm(tx, message)];
      case 'ReleaseReservation.v1':
        return [await this.release(tx, message)];
      case 'CancelConfirmedReservation.v1':
        return [await this.cancelConfirmed(tx, message)];
      default:
        throw new Error('Unexpected Inventory command');
    }
  }

  private async hold(tx: TransactionContext, message: Message<'HoldRoom'>): Promise<string> {
    const { reservationId, bookingId, roomId, quoteId, ownerId } = message.payload;
    const keys = { reservationId, bookingId, roomId, quoteId };
    const locked = await this.reservations.lockRoomContext(tx, roomId);
    const at = await this.uow.now(tx);
    const previous = await this.reservations.findIntent(tx, reservationId, true);
    const reject = async (reason: string, store = true) => {
      if (store) {
        await this.reservations.insertRejectedIntent(tx, {
          reservationId,
          bookingId,
          quoteId,
          roomId,
          at,
          correlationId: message.correlationId,
        });
      }
      return this.outbox.replyResult(tx, message, 'RoomHoldRejected', { ...keys, reason });
    };

    const quote = previous
      ? undefined
      : await this.reservations.findQuoteForRoom(tx, quoteId, roomId);
    const preCheck = ReservationAggregate.evaluatePreHoldChecks({
      hasPreviousIntent: Boolean(previous),
      quote: quote
        ? {
            ownerId: quote.ownerId,
            expiresAt: quote.expiresAt,
            guestCount: quote.snapshot.guestCount,
          }
        : undefined,
      requestedOwnerId: ownerId,
      now: at,
      commandDeadline: new Date(message.deadline!),
      roomActive: locked.roomActive,
      acceptingBookings: locked.acceptingBookings,
    });
    if (preCheck.rejected) {
      return reject(preCheck.reason, preCheck.storeIntent);
    }

    const capacityIssue = ReservationAggregate.evaluateCapacity(
      quote!.snapshot.guestCount,
      locked.roomCapacity,
    );
    if (capacityIssue) return reject(capacityIssue);

    await this.reservations.closeExpiredHolds(tx, roomId, at);
    if (await this.reservations.hasPriorIntentForQuoteOrBooking(tx, quoteId, bookingId)) {
      return reject('QUOTE_ALREADY_USED');
    }

    const { checkIn, checkOut, nights, nightlyPrices, totalAmount, currency, guestCount } =
      quote!.snapshot;
    if (await this.reservations.hasOverlappingActiveReservation(tx, roomId, checkIn, checkOut)) {
      return reject('ROOM_UNAVAILABLE');
    }

    const expiresAt = ReservationAggregate.computeHoldExpiry(at);
    const allocated = await this.reservations.tryInsertHeldReservation(tx, {
      reservationId,
      bookingId,
      quoteId,
      roomId,
      checkIn,
      checkOut,
      at,
      expiresAt,
      correlationId: message.correlationId,
    });
    if (allocated === 'OVERLAP_CONFLICT') {
      return reject('ROOM_UNAVAILABLE', false);
    }

    return this.outbox.replyResult(tx, message, 'RoomHeld', {
      ...keys,
      ownerId,
      stay: { checkIn, checkOut },
      guestCount,
      snapshot: { nights, nightlyPrices, totalAmount, currency },
      heldAt: at.toISOString(),
      expiresAt: expiresAt.toISOString(),
      reservationVersion: 1,
    });
  }

  private async confirm(
    tx: TransactionContext,
    message: Message<'ConfirmReservation'>,
  ): Promise<string> {
    const { reservationId, bookingId, roomId, amount } = message.payload;
    const keys = { reservationId, bookingId, roomId };
    await this.reservations.lockRoomContext(tx, roomId);
    const at = await this.uow.now(tx);
    await this.reservations.closeExpiredHolds(tx, roomId, at);
    const previous = await this.reservations.findIntent(tx, reservationId, true);
    const current =
      previous && sameReservationIdentity(previous, keys)
        ? await this.reservations.findReservation(tx, reservationId, true)
        : undefined;
    const commandDeadline = new Date(message.deadline!);
    const quoteTotal =
      previous && current?.state === 'HELD' && current.expires_at > at && commandDeadline > at
        ? await this.reservations.findQuoteTotalAmount(tx, previous.quote_id)
        : undefined;

    const decision = ReservationAggregate.evaluateConfirm({
      previous,
      current,
      keys,
      now: at,
      commandDeadline,
      quoteTotalAmount: quoteTotal,
      paidAmount: amount,
    });

    if (decision.outcome === 'REJECTED') {
      return this.outbox.replyResult(tx, message, 'ReservationConfirmationRejected', {
        ...keys,
        currentStatus: decision.currentStatus,
        intentStatus: decision.intentStatus,
        reason: decision.reason,
        observedAt: at.toISOString(),
        version: decision.version,
      });
    }

    if (decision.outcome === 'IDEMPOTENT_CONFIRMED') {
      return this.outbox.replyResult(tx, message, 'ReservationConfirmed', {
        bookingId,
        reservationId,
        confirmedAt: decision.confirmedAt.toISOString(),
        reservationVersion: decision.version,
      });
    }

    await this.reservations.markConfirmed(tx, reservationId, at);
    return this.outbox.replyResult(tx, message, 'ReservationConfirmed', {
      bookingId,
      reservationId,
      confirmedAt: decision.confirmedAt.toISOString(),
      reservationVersion: decision.nextVersion,
    });
  }

  private async cancelConfirmed(
    tx: TransactionContext,
    message: Message<'CancelConfirmedReservation'>,
  ): Promise<string> {
    const { reservationId, bookingId, roomId, cancellationId, expectedVersion } = message.payload;
    const keys = { reservationId, bookingId, roomId };
    const reply = { ...keys, cancellationId };
    await this.reservations.lockRoomContext(tx, roomId);
    const previous = await this.reservations.findIntent(tx, reservationId, true);
    const current = previous && sameReservationIdentity(previous, keys)
      ? await this.reservations.findReservation(tx, reservationId, true)
      : undefined;

    const decision = ReservationAggregate.evaluateCancelConfirmed({
      previous,
      current,
      keys,
      correlationId: message.correlationId,
      expectedVersion,
    });
    if (!decision.allowed) {
      return this.outbox.replyResult(tx, message, 'ConfirmedReservationCancellationRejected', {
        ...reply,
        reason: decision.reason,
      });
    }

    const at = await this.uow.now(tx);
    await this.reservations.markConfirmedCancelled(tx, reservationId, at);
    return this.outbox.replyResult(tx, message, 'ConfirmedReservationCancelled', {
      ...reply,
      version: decision.nextVersion,
      observedAt: at.toISOString(),
    });
  }

  private async release(
    tx: TransactionContext,
    message: Message<'ReleaseReservation'>,
  ): Promise<string> {
    const { reservationId, bookingId, roomId, quoteId } = message.payload;
    const keys = { reservationId, bookingId, roomId };
    await this.reservations.lockRoomContext(tx, roomId);
    const at = await this.uow.now(tx);
    await this.reservations.closeExpiredHolds(tx, roomId, at);
    const previous = await this.reservations.findIntent(tx, reservationId, true);
    if (previous && !sameReservationIdentity(previous, { ...keys, quoteId })) {
      throw new Error('Intent identity mismatch');
    }
    const current = previous
      ? await this.reservations.findReservation(tx, reservationId, true)
      : undefined;

    const decision = ReservationAggregate.evaluateRelease({
      previous,
      current,
      keys: { ...keys, quoteId },
    });

    if (decision.outcome === 'REJECTED_CONFIRMED') {
      return this.outbox.replyResult(tx, message, 'ReservationReleaseRejected', {
        ...keys,
        currentStatus: 'CONFIRMED',
        reason: 'NOT_RELEASABLE_CONFIRMED',
        version: decision.version,
      });
    }

    if (decision.outcome === 'CLOSED_BEFORE_HOLD') {
      await this.reservations.insertClosedBeforeHoldIntent(tx, {
        reservationId,
        bookingId,
        quoteId,
        roomId,
        at,
        correlationId: message.correlationId,
      });
      return this.outbox.replyResult(tx, message, 'ReservationClosed', {
        ...keys,
        closure: decision.closure,
        version: decision.version,
        observedAt: at.toISOString(),
      });
    }

    await this.reservations.applyRelease(tx, {
      reservationId,
      at,
      shouldReleaseReservation: decision.shouldReleaseReservation,
      shouldCloseIntent: decision.shouldCloseIntent,
    });
    return this.outbox.replyResult(tx, message, 'ReservationClosed', {
      ...keys,
      closure: decision.closure,
      version: decision.nextVersion,
      observedAt: at.toISOString(),
    });
  }

  async readReservationStatus(id: string) {
    return this.uow.runInTransaction(async (tx) => {
      const previous = await this.reservations.findIntent(tx, id, true);
      if (!previous) throw new DomainError(404, 'NOT_FOUND', 'Reservation not found.');
      const current = await this.reservations.findReservation(tx, id);
      return {
        reservationId: id,
        bookingId: previous.booking_id,
        roomId: previous.room_id,
        intentStatus: previous.state,
        version: previous.version,
        observedAt: (await this.uow.now(tx)).toISOString(),
        reservation: current
          ? {
              state: current.state,
              checkIn: current.check_in,
              checkOut: current.check_out,
              heldAt: current.held_at.toISOString(),
              expiresAt: current.expires_at.toISOString(),
              confirmedAt: current.confirmed_at?.toISOString() ?? null,
            }
          : null,
      };
    });
  }
}
