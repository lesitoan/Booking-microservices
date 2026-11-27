import { ormManager } from '../../platform/typeorm-database';
import { BookingEntity, BookingSagaEntity, BookingRecoveryEntity } from '../database/entities';
import { Inject, Injectable } from '@nestjs/common';
import { DATABASE } from '../../platform/database';
import { randomUUID } from 'node:crypto';
import type { Database, SqlSession } from '../../platform/database';
import type { BookingState } from '../../contracts/booking';
import { decode, type Message } from '../../contracts/events/messages';
import { transaction } from '../../platform/db';
import { ApiError } from '../../platform/http';

import { enqueue } from '../../platform/messaging';
import { type SagaState } from '../../domain/booking';
import { cancellationRefundAmount, customerRefundPercent, scheduledStay } from '../../domain/stay';
import { latestCancellation } from './cancellations.repository';
import { Participants } from '../participants/participants.service';
import { applyRefund, issueRefunds, stageRecovery } from './recovery.repository';
import { confirmedCancellationReason, handleConfirmedCancellation } from './confirmed-cancellation';
import { assertOwnerCanBook } from './account-booking-gate';

import type { Booking, Saga } from './bookings.repository';
import {
  readBooking,
  dbNow,
  project,
  step,
  readSaga,
  save,
  matches,
  bookingPath,
  notFound,
} from './bookings.repository';
@Injectable()
export class BookingWorkflowService {
  private timer?: NodeJS.Timeout;
  private task?: Promise<void>;

  constructor(
    @Inject(DATABASE) readonly pool: Database,
    readonly participants: Participants,
  ) {}

  start() {
    this.timer = setInterval(() => {
      if (this.task) return;
      this.task = this.sweep()
        .catch(() => {
          process.stderr.write(
            JSON.stringify({ level: 'warn', service: 'booking', code: 'SAGA_WATCHDOG_RETRY' }) +
              '\n',
          );
        })
        .finally(() => {
          this.task = undefined;
        });
    }, 1000).unref();
  }

  async close() {
    clearInterval(this.timer);
    await this.task;
  }

  async create(db: SqlSession, owner: string, quoteId: string, requestId: string) {
    const started = performance.now();
    const snapshot = await this.participants.quote(quoteId, owner, requestId);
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
    await assertOwnerCanBook(db, owner);
    const at = await dbNow(db);
    if (Date.parse(snapshot.expiresAt) <= at.getTime())
      throw new ApiError(409, 'QUOTE_EXPIRED', 'Quote has expired.');
    const deadline = new Date(at.getTime() + 15000);
    const inserted = await ormManager(db)
      .getRepository(BookingEntity)
      .createQueryBuilder()
      .insert()
      .values({
        id,
        owner_id: owner,
        quote_id: quoteId,
        reservation_id: reservationId,
        room_id: snapshot.roomId,
        attempt_id: attemptId,
        snapshot,
        ...scheduledStay(snapshot.checkIn, snapshot.checkOut),
        state: 'PENDING_HOLD',
      })
      .orIgnore()
      .returning('id')
      .execute();
    if (!inserted.raw.length)
      throw new ApiError(409, 'QUOTE_ALREADY_USED', 'The quote already has a booking.');
    await ormManager(db)
      .getRepository(BookingSagaEntity)
      .insert({ id: sagaId, booking_id: id, state: 'WAIT_HOLD', step_deadline: deadline });
    const messageId = await enqueue(
      db,
      'HoldRoom',
      'hold:' + reservationId,
      {
        bookingId: id,
        reservationId,
        quoteId,
        ownerId: owner,
        roomId: snapshot.roomId,
      },
      { correlationId: sagaId, causationId: requestId, deadline: deadline.toISOString() },
    );
    await step(db, sagaId, 'HoldRoom.v1', messageId);
    return { bookingId: id, state: 'PENDING_HOLD', statusUrl: bookingPath + '/' + id };
  }

  async detail(id: string, owner?: string) {
    const booking = await readBooking(this.pool, id);
    if (owner && owner !== booking.owner_id) throw notFound();
    const overview = project(booking);
    const recovery = await ormManager(this.pool)
      .getRepository(BookingRecoveryEntity)
      .find({
        where: { booking_id: id },
        order: { updated_at: 'ASC', id: 'ASC' },
      });
    const rows = recovery.map((r) => ({
      receiptId: r.receipt_id,
      refundId: r.refund_id,
      amount: r.amount,
      state: r.state,
      updatedAt: r.updated_at,
    }));
    const [request, at] = await Promise.all([
      latestCancellation(this.pool, id),
      dbNow(this.pool),
    ]);
    const pendingCancellation = request?.status === 'PENDING';
    const preArrival = booking.state === 'CONFIRMED' && !booking.checked_in_at;
    const refundPercent = preArrival && booking.receipt_id && !pendingCancellation
      ? customerRefundPercent(booking.scheduled_check_in_at, at)
      : null;
    const stay = {
      cancellation: request ? {
        cancellationId: request.id, source: request.source, status: request.status,
        reason: request.reason, requestedAt: request.requested_at,
        refundPercent: request.refund_percent, refundAmount: request.refund_amount,
        refundState: request.refund_state, refundId: request.refund_id,
        decidedAt: request.decided_at, decisionReason: request.decision_reason,
      } : null,
      customerRefund: refundPercent !== null ? {
        percent: refundPercent,
        amount: cancellationRefundAmount(booking.snapshot.totalAmount, refundPercent),
      } : null,
      checkInCode:
        owner && preArrival && !pendingCancellation && at < booking.scheduled_check_out_at
          ? booking.check_in_code
          : null,
      adminActions: owner ? [] : [
        ...(preArrival && pendingCancellation ? ['DECIDE_CANCELLATION'] : []),
        ...(preArrival && !pendingCancellation ? ['CANCEL'] : []),
        ...(preArrival && !pendingCancellation && at >= booking.scheduled_check_in_at && at < booking.scheduled_check_out_at ? ['CHECK_IN'] : []),
        ...(booking.state === 'CONFIRMED' && booking.checked_in_at && !booking.checked_out_at ? ['CHECK_OUT'] : []),
      ],
    };
    return { ...overview, stay, financialSummary: { ...overview.financialSummary, refunds: rows } };
  }

  async list(owner: string, query: { state?: BookingState; page: number; pageSize: number }) {
    const { state, page, pageSize } = query;
    const [records, total] = await ormManager(this.pool)
      .getRepository(BookingEntity)
      .findAndCount({
        where: { owner_id: owner, ...(state ? { state } : {}) },
        order: { created_at: 'DESC', id: 'ASC' },
        take: pageSize,
        skip: (page - 1) * pageSize,
      });
    return { items: records.map(project), total, page, pageSize };
  }

  async pay(db: SqlSession, id: string, owner: string, correlationId: string) {
    const booking = await readBooking(db, id, true);
    if (booking.owner_id !== owner) throw notFound();
    const saga = await readSaga(db, id);
    if (booking.state !== 'PAYMENT_PROCESSING') {
      if (
        booking.state !== 'AWAITING_PAYMENT' ||
        !booking.hold_expires_at ||
        booking.hold_expires_at <= (await dbNow(db))
      ) {
        throw new ApiError(409, 'INVALID_STATE', 'The booking is not accepting payment.');
      }
      const holdExpiresAt = booking.hold_expires_at.toISOString();
      booking.state = 'PAYMENT_PROCESSING';
      booking.attempt_requested = true;
      saga.state = 'WAIT_PAYMENT';
      const messageId = await enqueue(
        db,
        'PreparePayment',
        'prepare:' + booking.attempt_id,
        {
          bookingId: booking.id,
          attemptId: booking.attempt_id,
          ownerId: owner,
          amount: booking.snapshot.totalAmount,
          currency: 'VND',
          reservationId: booking.reservation_id,
          holdExpiresAt,
        },
        { correlationId: saga.id, causationId: correlationId, deadline: holdExpiresAt },
      );
      await step(db, saga.id, 'PreparePayment.v1', messageId);
      await save(db, booking, saga);
    }
    return {
      bookingId: id,
      state: 'PAYMENT_PROCESSING',
      attemptId: booking.attempt_id,
      statusUrl: '/api/v1/payments/' + booking.attempt_id,
    };
  }

  async cancel(
    db: SqlSession,
    id: string,
    owner: string,
    reason: string | undefined,
    correlationId: string,
  ) {
    const booking = await readBooking(db, id, true);
    if (booking.owner_id !== owner) throw notFound();
    const saga = await readSaga(db, id);
    if (booking.state !== 'PENDING_HOLD' && booking.state !== 'AWAITING_PAYMENT') {
      throw new ApiError(409, 'INVALID_STATE', 'The booking cannot be cancelled.');
    }
    await this.compensate(db, booking, saga, 'CUSTOMER_CANCELLED', correlationId);
    await step(db, saga.id, 'CUSTOMER_CANCELLED', undefined, { reason });
    await save(db, booking, saga);
    return { bookingId: id, state: 'CANCELLING', statusUrl: bookingPath + '/' + id };
  }

  async compensate(
    db: SqlSession,
    booking: Booking,
    saga: Saga,
    reason: string,
    causationId?: string,
  ): Promise<string[]> {
    booking.state = 'CANCELLING';
    booking.reason_code = reason;
    saga.state = 'COMPENSATING';
    saga.step_deadline = null;
    const context = { correlationId: saga.id, causationId };
    const release = await enqueue(
      db,
      'ReleaseReservation',
      'release:' + booking.reservation_id,
      {
        bookingId: booking.id,
        reservationId: booking.reservation_id,
        roomId: booking.room_id,
        quoteId: booking.quote_id,
        reason,
      },
      context,
    );
    const close = await enqueue(
      db,
      'ClosePaymentAttempt',
      'close:' + booking.attempt_id,
      { bookingId: booking.id, attemptId: booking.attempt_id, reason },
      context,
    );
    await step(db, saga.id, 'ReleaseReservation.v1', release, { reason });
    await step(db, saga.id, 'ClosePaymentAttempt.v1', close, { reason });
    return [release, close];
  }

  private async replay(
    db: SqlSession,
    saga: Saga,
    kind: string,
    cause?: string,
  ): Promise<string | undefined> {
    const {
      rows: [stored],
    } = await db.query<{ envelope: unknown }>(
      'SELECT o.envelope FROM saga_steps s JOIN outbox o ON o.id=s.message_id WHERE s.saga_id=$1 AND s.kind=$2 ORDER BY s.id DESC LIMIT 1',
      [saga.id, kind],
    );
    if (!stored) return undefined;
    const source = decode(stored.envelope);
    const messageId = randomUUID();
    await db.query('INSERT INTO outbox(id,envelope) VALUES ($1,$2)', [
      messageId,
      JSON.stringify({
        ...source,
        messageId,
        occurredAt: (await dbNow(db)).toISOString(),
        causationId: cause ?? source.messageId,
      }),
    ]);
    await step(db, saga.id, kind, messageId, { replays: source.messageId });
    return messageId;
  }

  async recover(db: SqlSession, booking: Booking, saga: Saga, cause: string): Promise<string[]> {
    if (booking.reason_code === confirmedCancellationReason) {
      const kind = saga.state === 'COMPENSATING' ? 'CancelConfirmedReservation.v1'
        : saga.state === 'WAIT_REFUND' || (saga.state === 'NEEDS_ATTENTION' && booking.state === 'CANCELLED')
          ? 'RefundCancelledBooking.v1' : undefined;
      const replayed = kind && await this.replay(db, saga, kind, cause);
      if (replayed) return [replayed];
      throw new ApiError(409, 'INVALID_STATE', 'There is no cancellation operation to recover.');
    }
    if (saga.state === 'WAIT_CONFIRM') {
      saga.step_deadline = await dbNow(db);
      return [];
    }
    const kinds: Partial<Record<SagaState, string[]>> = {
      WAIT_HOLD: ['HoldRoom.v1'],
      WAIT_PAYMENT: ['PreparePayment.v1'],
      COMPENSATING: ['ReleaseReservation.v1', 'ClosePaymentAttempt.v1'],
      WAIT_REFUND: ['RefundReceipt.v1'],
      NEEDS_ATTENTION: ['RefundReceipt.v1'],
    };
    const ids: string[] = [];
    for (const kind of kinds[saga.state] ?? []) {
      const id = await this.replay(db, saga, kind, cause);
      if (id) ids.push(id);
    }
    if (!ids.length || booking.state === 'CONFIRMED') {
      throw new ApiError(409, 'INVALID_STATE', 'There is no operation to recover in this state.');
    }
    return ids;
  }

  async completeClosure(db: SqlSession, booking: Booking, saga: Saga): Promise<string[]> {
    if (saga.state === 'COMPENSATING' && booking.receipt_id) {
      await stageRecovery(db, booking, booking.receipt_id, booking.snapshot.totalAmount);
    }
    const refunds = await issueRefunds(db, booking, saga);
    if (refunds.length) return refunds;
    if (
      saga.state === 'COMPENSATING' &&
      booking.reservation_proof &&
      booking.instructions_closed &&
      !booking.receipt_id
    ) {
      const mismatch = booking.reason_code === 'QUOTE_SNAPSHOT_MISMATCH';
      booking.state = mismatch ? 'MANUAL_REVIEW' : 'CANCELLED';
      saga.state = mismatch ? 'NEEDS_ATTENTION' : 'COMPENSATED';
    }
    return [];
  }

  async handle(db: SqlSession, message: Message): Promise<string[]> {
    const id = message.payload.bookingId;
    if (!id) return [];
    const booking = await readBooking(db, id, true);
    const saga = await readSaga(db, id);
    const data = message.payload;
    if (
      saga.id !== message.correlationId ||
      ('reservationId' in data && data.reservationId !== booking.reservation_id) ||
      ('attemptId' in data && data.attemptId !== booking.attempt_id)
    )
      throw Error('Saga identity mismatch');
    await step(db, saga.id, message.type, message.messageId, {
      operationKey: message.operationKey,
    });
    if (booking.reason_code === confirmedCancellationReason && message.type !== 'ReceiptReviewOpened.v1') {
      return handleConfirmedCancellation(db, booking, saga, message);
    }
    let pending: string[] = [];
    switch (message.type) {
      case 'RoomHeld.v1': {
        if (saga.state !== 'WAIT_HOLD') return [];
        const payload = message.payload;
        const expiresAt = new Date(payload.expiresAt);
        if (!matches(booking, payload) || expiresAt <= (await dbNow(db))) {
          pending = await this.compensate(
            db,
            booking,
            saga,
            matches(booking, payload) ? 'HOLD_EXPIRED' : 'QUOTE_SNAPSHOT_MISMATCH',
            message.messageId,
          );
          break;
        }
        booking.state = 'AWAITING_PAYMENT';
        booking.hold_expires_at = expiresAt;
        booking.reservation_version = payload.reservationVersion;
        saga.state = 'WAIT_CUSTOMER_PAYMENT';
        saga.step_deadline = expiresAt;
        break;
      }
      case 'RoomHoldRejected.v1':
        if (saga.state !== 'WAIT_HOLD') return [];
        booking.state = 'FAILED';
        booking.reason_code = message.payload.reason;
        saga.state = 'FAILED';
        saga.step_deadline = null;
        break;
      case 'PaymentReady.v1':
        if (saga.state !== 'WAIT_PAYMENT') return [];
        break;
      case 'PaymentDeclined.v1':
      case 'PaymentPreparationRejected.v1':
        if (saga.state !== 'WAIT_PAYMENT') return [];
        pending = await this.compensate(
          db,
          booking,
          saga,
          message.type === 'PaymentDeclined.v1' ? 'PAYMENT_DECLINED' : message.payload.reason,
          message.messageId,
        );
        break;
      case 'PaymentSucceeded.v1': {
        const receipt = message.payload;
        if (
          booking.allocation_id === receipt.allocationId &&
          booking.receipt_id === receipt.receiptId
        )
          return [];
        if (receipt.amount !== booking.snapshot.totalAmount)
          throw Error('Allocation amount does not match quote');
        booking.receipt_id = receipt.receiptId;
        booking.allocation_id = receipt.allocationId;
        if (saga.state !== 'WAIT_PAYMENT') {
          if (booking.state !== 'CONFIRMED' && saga.state !== 'WAIT_CONFIRM') {
            await stageRecovery(db, booking, receipt.receiptId, receipt.amount);
            if (!booking.reservation_proof && saga.state !== 'COMPENSATING') {
              pending = await this.compensate(db, booking, saga, 'LATE_PAYMENT', message.messageId);
            } else {
              pending = await this.completeClosure(db, booking, saga);
            }
          }
          break;
        }
        booking.state = 'CONFIRMING';
        saga.state = 'WAIT_CONFIRM';
        saga.step_deadline = booking.hold_expires_at;
        const command = await enqueue(
          db,
          'ConfirmReservation',
          'confirm:' + booking.reservation_id,
          {
            bookingId: booking.id,
            reservationId: booking.reservation_id,
            roomId: booking.room_id,
            attemptId: booking.attempt_id,
            receiptId: receipt.receiptId,
            amount: receipt.amount,
            currency: 'VND',
          },
          {
            correlationId: saga.id,
            causationId: message.messageId,
            deadline: booking.hold_expires_at!.toISOString(),
          },
        );
        await step(db, saga.id, 'ConfirmReservation.v1', command);
        pending = [command];
        break;
      }
      case 'ReservationConfirmed.v1': {
        const { confirmedAt, reservationVersion } = message.payload;
        if (
          !booking.allocation_id ||
          !booking.receipt_id ||
          (booking.reservation_version ?? 0) > reservationVersion
        )
          return [];
        booking.state = 'CONFIRMED';
        booking.reason_code = null;
        booking.confirmed_at = new Date(confirmedAt);
        booking.reservation_version = reservationVersion;
        saga.state = 'COMPLETED';
        saga.step_deadline = null;
        break;
      }
      case 'ReservationConfirmationRejected.v1':
        if (saga.state !== 'WAIT_CONFIRM') return [];
        pending = await this.compensate(db, booking, saga, 'CONFIRM_REJECTED', message.messageId);
        break;
      case 'ReceiptRequiresRefund.v1':
        if (booking.state === 'CONFIRMED') return [];
        await stageRecovery(db, booking, message.payload.receiptId, message.payload.amount);
        if (
          !booking.reservation_proof &&
          ['FAILED', 'COMPENSATED', 'NEEDS_ATTENTION'].includes(saga.state)
        ) {
          pending = await this.compensate(db, booking, saga, 'LATE_PAYMENT', message.messageId);
        } else {
          pending = await this.completeClosure(db, booking, saga);
        }
        break;
      case 'RefundPending.v1':
      case 'RefundSucceeded.v1':
      case 'RefundRequiresAttention.v1':
        await applyRefund(db, booking, saga, message);
        break;
      case 'ReceiptReviewOpened.v1':
        if (
          !booking.financial_issues.some((issue) => issue.reviewId === message.payload.reviewId)
        ) {
          booking.financial_issues.push({
            reviewId: message.payload.reviewId,
            reason: message.payload.reason,
          });
        }
        break;
      case 'ReservationExpired.v1':
        if (
          !['WAIT_HOLD', 'WAIT_CUSTOMER_PAYMENT', 'WAIT_PAYMENT'].includes(saga.state) ||
          (booking.reservation_version ?? 0) > message.payload.version
        )
          return [];
        pending = await this.compensate(db, booking, saga, 'HOLD_EXPIRED', message.messageId);
        break;
      case 'ReservationClosed.v1': {
        const { closure, version, observedAt } = message.payload;
        if ((booking.reservation_version ?? 0) > version || booking.state === 'CONFIRMED')
          return [];
        booking.reservation_version = version;
        booking.reservation_proof = {
          source: 'inventory',
          reservationId: booking.reservation_id,
          bookingId: booking.id,
          closure,
          version,
          observedAt,
          resultMessageId: message.messageId,
        };
        pending = await this.completeClosure(db, booking, saga);
        break;
      }
      case 'PaymentAttemptClosed.v1': {
        booking.instructions_closed = true;
        booking.allocation_id ??= message.payload.allocationId ?? null;
        booking.receipt_id ??= message.payload.receiptId ?? null;
        pending = await this.completeClosure(db, booking, saga);
        break;
      }
      case 'ReservationReleaseRejected.v1':
        if (booking.state === 'CONFIRMED') return [];
        if (booking.allocation_id && booking.receipt_id) {
          booking.state = 'CONFIRMING';
          saga.state = 'WAIT_CONFIRM';
          saga.step_deadline = await dbNow(db);
        } else {
          booking.state = 'MANUAL_REVIEW';
          saga.state = 'NEEDS_ATTENTION';
          booking.reason_code = message.payload.reason;
        }
        break;
      default:
        return [];
    }
    await save(db, booking, saga);
    return pending;
  }

  private async recoverConfirm(id: string, sagaId: string): Promise<void> {
    const current = await readBooking(this.pool, id);
    const view = await this.participants
      .reservation(current.reservation_id, sagaId)
      .catch(() => undefined);
    await transaction(this.pool, async (db) => {
      const booking = await readBooking(db, id, true);
      const saga = await readSaga(db, id);
      const at = await dbNow(db);
      if (saga.state !== 'WAIT_CONFIRM' || !saga.step_deadline || saga.step_deadline > at) return;
      const matches =
        view?.bookingId === booking.id &&
        view.reservationId === booking.reservation_id &&
        view.roomId === booking.room_id &&
        view.version >= (booking.reservation_version ?? 0);
      if (
        matches &&
        view.reservation?.state === 'CONFIRMED' &&
        view.reservation.confirmedAt &&
        booking.allocation_id
      ) {
        booking.state = 'CONFIRMED';
        booking.reason_code = null;
        booking.confirmed_at = new Date(view.reservation.confirmedAt);
        booking.reservation_version = view.version;
        saga.state = 'COMPLETED';
        saga.step_deadline = null;
        await step(db, saga.id, 'INVENTORY_CONFIRM_RECONCILED', undefined, {
          version: view.version,
        });
      } else if (matches && view.intentStatus === 'CLOSED') {
        await this.compensate(db, booking, saga, 'CONFIRM_REJECTED');
      } else {
        if (matches) await this.replay(db, saga, 'ConfirmReservation.v1');
        saga.step_deadline = new Date(at.getTime() + 3000);
      }
      await save(db, booking, saga);
    });
  }

  private async sweep(): Promise<void> {
    const confirmations = await this.pool.query<{ id: string; booking_id: string }>(
      "SELECT id,booking_id FROM booking_sagas WHERE state='WAIT_CONFIRM' AND step_deadline<=clock_timestamp() ORDER BY step_deadline LIMIT 4",
    );
    await Promise.allSettled(
      confirmations.rows.map((item) => this.recoverConfirm(item.booking_id, item.id)),
    );
    const { rows } = await this.pool.query<{ booking_id: string }>(
      "SELECT booking_id FROM booking_sagas WHERE state IN ('WAIT_HOLD','WAIT_CUSTOMER_PAYMENT','WAIT_PAYMENT') AND step_deadline <= clock_timestamp() ORDER BY step_deadline LIMIT 30",
    );
    for (const { booking_id } of rows) {
      await transaction(this.pool, async (db) => {
        const booking = await readBooking(db, booking_id, true);
        const saga = await readSaga(db, booking_id);
        if (
          !['WAIT_HOLD', 'WAIT_CUSTOMER_PAYMENT', 'WAIT_PAYMENT'].includes(saga.state) ||
          !saga.step_deadline ||
          saga.step_deadline > (await dbNow(db))
        )
          return;
        await this.compensate(
          db,
          booking,
          saga,
          saga.state === 'WAIT_HOLD' ? 'HOLD_RESULT_TIMEOUT' : 'HOLD_EXPIRED',
        );
        await save(db, booking, saga);
      });
    }
  }
}
