import { Inject, Injectable } from '@nestjs/common';
import { DATABASE_POOL } from '../../../../packages/technical/database.module';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { BookingState } from '../../../../packages/contracts/booking';
import { decode, type Message, type Payload } from '../../../../packages/contracts/events/messages';
import { transaction } from '../../../../packages/technical/db';
import { ApiError } from '../../../../packages/technical/http';
import { fingerprint } from '../../../../packages/technical/idempotency';
import { enqueue } from '../../../../packages/technical/messaging';
import { allowedActions, type QuoteSnapshot, type SagaState } from '../core/booking';
import { Participants } from './participants';
import { applyRefund, issueRefunds, stageRecovery } from './recovery';

export type Booking = {
  id: string; owner_id: string; quote_id: string; reservation_id: string; room_id: string; attempt_id: string;
  snapshot: QuoteSnapshot; state: BookingState; reason_code: string | null; hold_expires_at: Date | null;
  reservation_version: number | null; attempt_requested: boolean; allocation_id: string | null; receipt_id: string | null;
  financial_issues: { reviewId: string; reason: string }[]; reservation_proof: Payload<'RefundReceipt'>['reservationClosedProof'] | null;
  instructions_closed: boolean; confirmed_at: Date | null; version: number; created_at: Date; updated_at: Date;
};
export type Saga = { id: string; state: SagaState; step_deadline: Date | null; version: number };
export const bookingPath = '/api/v1/bookings';
export const notFound = () => new ApiError(404, 'NOT_FOUND', 'Booking not found.');

export async function readBooking(db: Pool | PoolClient, id: string, lock = false): Promise<Booking> {
  const { rows } = await db.query<Booking>('SELECT * FROM bookings WHERE id=$1' + (lock ? ' FOR UPDATE' : ''), [id]);
  if (!rows[0]) throw notFound();
  return rows[0];
}

export async function dbNow(db: PoolClient): Promise<Date> {
  return (await db.query<{ now: Date }>('SELECT clock_timestamp() AS now')).rows[0].now;
}

function project(booking: Booking) {
  const { ownerId: _owner, availabilityGuaranteed: _availability, expiresAt: _expiry, ...snapshot } = booking.snapshot;
  return {
    bookingId: booking.id, reservationId: booking.reservation_id, snapshot, state: booking.state,
    reasonCode: booking.reason_code, holdExpiresAt: booking.hold_expires_at?.toISOString() ?? null,
    attemptId: booking.attempt_requested ? booking.attempt_id : null,
    confirmedAt: booking.confirmed_at?.toISOString() ?? null,
    financialSummary: { allocationId: booking.allocation_id, issues: booking.financial_issues, updatedAt: booking.updated_at },
    allowedActions: allowedActions(booking.state, booking.attempt_requested),
    version: booking.version, createdAt: booking.created_at, updatedAt: booking.updated_at,
  };
}

export async function step(db: PoolClient, sagaId: string, kind: string, messageId?: string, detail: unknown = {}) {
  await db.query('INSERT INTO saga_steps(saga_id,kind,message_id,detail) VALUES ($1,$2,$3,$4) ON CONFLICT(message_id) DO NOTHING',
    [sagaId, kind, messageId ?? null, JSON.stringify(detail)]);
}

export async function readSaga(db: PoolClient, bookingId: string): Promise<Saga> {
  return (await db.query<Saga>('SELECT id,state,step_deadline,version FROM booking_sagas WHERE booking_id=$1 FOR UPDATE', [bookingId])).rows[0];
}

export async function save(db: PoolClient, booking: Booking, saga: Saga): Promise<void> {
  await db.query(
    'UPDATE bookings SET state=$2,reason_code=$3,hold_expires_at=$4,reservation_version=$5,attempt_requested=$6,allocation_id=$7,' +
    'receipt_id=$8,financial_issues=$9,reservation_proof=$10,instructions_closed=$11,confirmed_at=$12,version=version+1,updated_at=clock_timestamp() WHERE id=$1',
    [booking.id, booking.state, booking.reason_code, booking.hold_expires_at, booking.reservation_version,
      booking.attempt_requested, booking.allocation_id, booking.receipt_id, JSON.stringify(booking.financial_issues),
      booking.reservation_proof ? JSON.stringify(booking.reservation_proof) : null, booking.instructions_closed, booking.confirmed_at],
  );
  await db.query('UPDATE booking_sagas SET state=$2,step_deadline=$3,version=version+1,updated_at=clock_timestamp() WHERE id=$1',
    [saga.id, saga.state, saga.step_deadline]);
}

function matches(booking: Booking, held: Payload<'RoomHeld'>): boolean {
  const { ownerId, nights, totalAmount, guestCount, nightlyPrices, currency, checkIn, checkOut } = booking.snapshot;
  return held.ownerId === ownerId && held.quoteId === booking.quote_id && held.roomId === booking.room_id &&
    held.stay.checkIn === checkIn && held.stay.checkOut === checkOut && held.guestCount === guestCount &&
    fingerprint(held.snapshot) === fingerprint({ nights, totalAmount, currency, nightlyPrices });
}

@Injectable()
export class Bookings {
  private timer?: NodeJS.Timeout;
  private task?: Promise<void>;

  constructor(@Inject(DATABASE_POOL) readonly pool: Pool, readonly participants: Participants) {}

  start() {
    this.timer = setInterval(() => {
      if (this.task) return;
      this.task = this.sweep().catch(() => {
        process.stderr.write(JSON.stringify({ level: 'warn', service: 'booking', code: 'SAGA_WATCHDOG_RETRY' }) + '\n');
      }).finally(() => { this.task = undefined; });
    }, 1000).unref();
  }

  async close() {
    clearInterval(this.timer);
    await this.task;
  }

  async create(db: PoolClient, owner: string, quoteId: string, requestId: string) {
    const started = performance.now();
    const snapshot = await this.participants.quote(quoteId, owner, requestId);
    process.stdout.write(JSON.stringify({
      level: 'info', service: 'booking', event: 'QUOTE_DEPENDENCY', correlationId: requestId,
      durationMs: Number((performance.now() - started).toFixed(2)), outcome: 'OK',
    }) + '\n');
    const id = randomUUID();
    const sagaId = randomUUID();
    const reservationId = randomUUID();
    const attemptId = randomUUID();
    const at = await dbNow(db);
    if (Date.parse(snapshot.expiresAt) <= at.getTime()) throw new ApiError(409, 'QUOTE_EXPIRED', 'Quote has expired.');
    const deadline = new Date(at.getTime() + 15000);
    const inserted = await db.query(
      "INSERT INTO bookings(id,owner_id,quote_id,reservation_id,room_id,attempt_id,snapshot,state) VALUES ($1,$2,$3,$4,$5,$6,$7,'PENDING_HOLD') ON CONFLICT(quote_id) DO NOTHING",
      [id, owner, quoteId, reservationId, snapshot.roomId, attemptId, JSON.stringify(snapshot)],
    );
    if (!inserted.rowCount) throw new ApiError(409, 'QUOTE_ALREADY_USED', 'The quote already has a booking.');
    await db.query("INSERT INTO booking_sagas(id,booking_id,state,step_deadline) VALUES ($1,$2,'WAIT_HOLD',$3)", [sagaId, id, deadline]);
    const messageId = await enqueue(db, 'HoldRoom', 'hold:' + reservationId, {
      bookingId: id, reservationId, quoteId, ownerId: owner, roomId: snapshot.roomId,
    }, { correlationId: sagaId, causationId: requestId, deadline: deadline.toISOString() });
    await step(db, sagaId, 'HoldRoom.v1', messageId);
    return { bookingId: id, state: 'PENDING_HOLD', statusUrl: bookingPath + '/' + id };
  }

  async detail(id: string, owner?: string) {
    const booking = await readBooking(this.pool, id);
    if (owner && owner !== booking.owner_id) throw notFound();
    const overview = project(booking);
    const { rows } = await this.pool.query(
      'SELECT receipt_id AS "receiptId",refund_id AS "refundId",amount::text,state,updated_at AS "updatedAt" ' +
      'FROM booking_recovery WHERE booking_id=$1 ORDER BY updated_at,id', [id],
    );
    return { ...overview, financialSummary: { ...overview.financialSummary, refunds: rows } };
  }

  async list(owner: string, query: { state?: BookingState; page: number; pageSize: number }) {
    const { state, page, pageSize } = query;
    const { rows } = await this.pool.query<{ total: number; records: Booking[] }>(
      'WITH matches AS MATERIALIZED (SELECT * FROM bookings WHERE owner_id=$1 AND ($2::text IS NULL OR state=$2)) ' +
      "SELECT (SELECT count(*)::int FROM matches) AS total,coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.created_at DESC,p.id),'[]') AS records " +
      'FROM (SELECT * FROM matches ORDER BY created_at DESC,id LIMIT $3 OFFSET $4) p',
      [owner, state ?? null, pageSize, (page - 1) * pageSize],
    );
    return {
      items: rows[0].records.map(record => project({
        ...record, hold_expires_at: record.hold_expires_at ? new Date(record.hold_expires_at) : null,
        confirmed_at: record.confirmed_at ? new Date(record.confirmed_at) : null,
      })),
      total: rows[0].total, page, pageSize,
    };
  }

  async pay(db: PoolClient, id: string, owner: string, correlationId: string) {
    const booking = await readBooking(db, id, true);
    if (booking.owner_id !== owner) throw notFound();
    const saga = await readSaga(db, id);
    if (booking.state !== 'PAYMENT_PROCESSING') {
      if (booking.state !== 'AWAITING_PAYMENT' || !booking.hold_expires_at || booking.hold_expires_at <= await dbNow(db)) {
        throw new ApiError(409, 'INVALID_STATE', 'The booking is not accepting payment.');
      }
      const holdExpiresAt = booking.hold_expires_at.toISOString();
      booking.state = 'PAYMENT_PROCESSING';
      booking.attempt_requested = true;
      saga.state = 'WAIT_PAYMENT';
      const messageId = await enqueue(db, 'PreparePayment', 'prepare:' + booking.attempt_id, {
        bookingId: booking.id, attemptId: booking.attempt_id, ownerId: owner, amount: booking.snapshot.totalAmount,
        currency: 'VND', reservationId: booking.reservation_id, holdExpiresAt,
      }, { correlationId: saga.id, causationId: correlationId, deadline: holdExpiresAt });
      await step(db, saga.id, 'PreparePayment.v1', messageId);
      await save(db, booking, saga);
    }
    return { bookingId: id, state: 'PAYMENT_PROCESSING', attemptId: booking.attempt_id, statusUrl: '/api/v1/payments/' + booking.attempt_id };
  }

  async cancel(db: PoolClient, id: string, owner: string, reason: string | undefined, correlationId: string) {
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

  async compensate(db: PoolClient, booking: Booking, saga: Saga, reason: string, causationId?: string): Promise<string[]> {
    booking.state = 'CANCELLING';
    booking.reason_code = reason;
    saga.state = 'COMPENSATING';
    saga.step_deadline = null;
    const context = { correlationId: saga.id, causationId };
    const release = await enqueue(db, 'ReleaseReservation', 'release:' + booking.reservation_id,
      { bookingId: booking.id, reservationId: booking.reservation_id, roomId: booking.room_id, quoteId: booking.quote_id, reason }, context);
    const close = await enqueue(db, 'ClosePaymentAttempt', 'close:' + booking.attempt_id,
      { bookingId: booking.id, attemptId: booking.attempt_id, reason }, context);
    await step(db, saga.id, 'ReleaseReservation.v1', release, { reason });
    await step(db, saga.id, 'ClosePaymentAttempt.v1', close, { reason });
    return [release, close];
  }

  private async replay(db: PoolClient, saga: Saga, kind: string, cause?: string): Promise<string | undefined> {
    const { rows: [stored] } = await db.query<{ envelope: unknown }>(
      'SELECT o.envelope FROM saga_steps s JOIN outbox o ON o.id=s.message_id WHERE s.saga_id=$1 AND s.kind=$2 ORDER BY s.id DESC LIMIT 1',
      [saga.id, kind],
    );
    if (!stored) return undefined;
    const source = decode(stored.envelope);
    const messageId = randomUUID();
    await db.query('INSERT INTO outbox(id,envelope) VALUES ($1,$2)', [messageId, JSON.stringify({
      ...source, messageId, occurredAt: (await dbNow(db)).toISOString(), causationId: cause ?? source.messageId,
    })]);
    await step(db, saga.id, kind, messageId, { replays: source.messageId });
    return messageId;
  }

  async recover(db: PoolClient, booking: Booking, saga: Saga, cause: string): Promise<string[]> {
    if (saga.state === 'WAIT_CONFIRM') {
      saga.step_deadline = await dbNow(db);
      return [];
    }
    const kinds: Partial<Record<SagaState,string[]>> = {
      WAIT_HOLD: ['HoldRoom.v1'], WAIT_PAYMENT: ['PreparePayment.v1'],
      COMPENSATING: ['ReleaseReservation.v1','ClosePaymentAttempt.v1'],
      WAIT_REFUND: ['RefundReceipt.v1'], NEEDS_ATTENTION: ['RefundReceipt.v1'],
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

  async completeClosure(db: PoolClient, booking: Booking, saga: Saga): Promise<string[]> {
    if (saga.state === 'COMPENSATING' && booking.receipt_id) {
      await stageRecovery(db, booking, booking.receipt_id, booking.snapshot.totalAmount);
    }
    const refunds = await issueRefunds(db, booking, saga);
    if (refunds.length) return refunds;
    if (saga.state === 'COMPENSATING' && booking.reservation_proof && booking.instructions_closed && !booking.receipt_id) {
      const mismatch = booking.reason_code === 'QUOTE_SNAPSHOT_MISMATCH';
      booking.state = mismatch ? 'MANUAL_REVIEW' : 'CANCELLED';
      saga.state = mismatch ? 'NEEDS_ATTENTION' : 'COMPENSATED';
    }
    return [];
  }

  async handle(db: PoolClient, message: Message): Promise<string[]> {
    const id = message.payload.bookingId;
    if (!id) return [];
    const booking = await readBooking(db, id, true);
    const saga = await readSaga(db, id);
    const data = message.payload;
    if (saga.id !== message.correlationId ||
        ('reservationId' in data && data.reservationId !== booking.reservation_id) ||
        ('attemptId' in data && data.attemptId !== booking.attempt_id)) throw Error('Saga identity mismatch');
    await step(db, saga.id, message.type, message.messageId, { operationKey: message.operationKey });
    let pending: string[] = [];
    switch (message.type) {
      case 'RoomHeld.v1': {
        if (saga.state !== 'WAIT_HOLD') return [];
        const payload = message.payload;
        const expiresAt = new Date(payload.expiresAt);
        if (!matches(booking, payload) || expiresAt <= await dbNow(db)) {
          pending = await this.compensate(db, booking, saga, matches(booking, payload) ? 'HOLD_EXPIRED' : 'QUOTE_SNAPSHOT_MISMATCH', message.messageId);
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
        pending = await this.compensate(db, booking, saga,
          message.type === 'PaymentDeclined.v1' ? 'PAYMENT_DECLINED' : message.payload.reason, message.messageId);
        break;
      case 'PaymentSucceeded.v1': {
        const receipt = message.payload;
        if (booking.allocation_id === receipt.allocationId && booking.receipt_id === receipt.receiptId) return [];
        if (receipt.amount !== booking.snapshot.totalAmount) throw Error('Allocation amount does not match quote');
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
        const command = await enqueue(db, 'ConfirmReservation', 'confirm:' + booking.reservation_id, {
          bookingId: booking.id, reservationId: booking.reservation_id, roomId: booking.room_id,
          attemptId: booking.attempt_id, receiptId: receipt.receiptId, amount: receipt.amount, currency: 'VND',
        }, { correlationId: saga.id, causationId: message.messageId, deadline: booking.hold_expires_at!.toISOString() });
        await step(db, saga.id, 'ConfirmReservation.v1', command);
        pending = [command];
        break;
      }
      case 'ReservationConfirmed.v1': {
        const { confirmedAt, reservationVersion } = message.payload;
        if (!booking.allocation_id || !booking.receipt_id || (booking.reservation_version ?? 0) > reservationVersion) return [];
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
        if (!booking.reservation_proof && ['FAILED','COMPENSATED','NEEDS_ATTENTION'].includes(saga.state)) {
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
        if (!booking.financial_issues.some(issue => issue.reviewId === message.payload.reviewId)) {
          booking.financial_issues.push({ reviewId: message.payload.reviewId, reason: message.payload.reason });
        }
        break;
      case 'ReservationExpired.v1':
        if (!['WAIT_HOLD','WAIT_CUSTOMER_PAYMENT','WAIT_PAYMENT'].includes(saga.state) ||
            (booking.reservation_version ?? 0) > message.payload.version) return [];
        pending = await this.compensate(db, booking, saga, 'HOLD_EXPIRED', message.messageId);
        break;
      case 'ReservationClosed.v1': {
        const { closure, version, observedAt } = message.payload;
        if ((booking.reservation_version ?? 0) > version || booking.state === 'CONFIRMED') return [];
        booking.reservation_version = version;
        booking.reservation_proof = {
          source: 'inventory', reservationId: booking.reservation_id, bookingId: booking.id,
          closure, version, observedAt, resultMessageId: message.messageId,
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
    const view = await this.participants.reservation(current.reservation_id, sagaId).catch(() => undefined);
    await transaction(this.pool, async db => {
      const booking = await readBooking(db, id, true);
      const saga = await readSaga(db, id);
      const at = await dbNow(db);
      if (saga.state !== 'WAIT_CONFIRM' || !saga.step_deadline || saga.step_deadline > at) return;
      const matches = view?.bookingId === booking.id && view.reservationId === booking.reservation_id &&
        view.roomId === booking.room_id && view.version >= (booking.reservation_version ?? 0);
      if (matches && view.reservation?.state === 'CONFIRMED' && view.reservation.confirmedAt && booking.allocation_id) {
        booking.state = 'CONFIRMED';
        booking.reason_code = null;
        booking.confirmed_at = new Date(view.reservation.confirmedAt);
        booking.reservation_version = view.version;
        saga.state = 'COMPLETED';
        saga.step_deadline = null;
        await step(db, saga.id, 'INVENTORY_CONFIRM_RECONCILED', undefined, { version: view.version });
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
    await Promise.allSettled(confirmations.rows.map(item => this.recoverConfirm(item.booking_id, item.id)));
    const { rows } = await this.pool.query<{ booking_id: string }>(
      "SELECT booking_id FROM booking_sagas WHERE state IN ('WAIT_HOLD','WAIT_CUSTOMER_PAYMENT','WAIT_PAYMENT') AND step_deadline <= clock_timestamp() ORDER BY step_deadline LIMIT 30",
    );
    for (const { booking_id } of rows) {
      await transaction(this.pool, async db => {
        const booking = await readBooking(db, booking_id, true);
        const saga = await readSaga(db, booking_id);
        if (!['WAIT_HOLD','WAIT_CUSTOMER_PAYMENT','WAIT_PAYMENT'].includes(saga.state) ||
            !saga.step_deadline || saga.step_deadline > await dbNow(db)) return;
        await this.compensate(db, booking, saga, saga.state === 'WAIT_HOLD' ? 'HOLD_RESULT_TIMEOUT' : 'HOLD_EXPIRED');
        await save(db, booking, saga);
      });
    }
  }
}
