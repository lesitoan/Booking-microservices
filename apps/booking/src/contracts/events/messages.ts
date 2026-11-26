import { z } from 'zod';
import { instant, stayDate, uuid } from '../http';
import { envelope, type Envelope } from './envelope';

const vnd = z.string().regex(/^[1-9][0-9]{0,13}$/);
const money = { amount: vnd, currency: z.literal('VND') };
const stay = z.object({ checkIn: stayDate, checkOut: stayDate });
const guestCount = z.number().int().min(1).max(10);
const version = z.number().int().positive();
const booking = { bookingId: uuid };
const reservation = { ...booking, reservationId: uuid };
const roomReservation = { ...reservation, roomId: uuid };
const quoted = { ...roomReservation, quoteId: uuid };
const payment = { ...booking, attemptId: uuid };
const receipt = { ...payment, receiptId: uuid };
const refund = {
  ...booking,
  receiptId: uuid,
  compensationKey: z.string().min(1).max(128),
  refundId: uuid,
};
const reason = z.string().min(1).max(255);
export const closure = z.enum(['RELEASED', 'EXPIRED', 'ALREADY_CLOSED', 'CLOSED_BEFORE_HOLD']);
export const closedProof = z.object({
  source: z.literal('inventory'),
  reservationId: uuid,
  bookingId: uuid,
  closure,
  version,
  observedAt: instant,
  resultMessageId: uuid,
});

const definitions = {
  HoldRoom: z.object({ ...quoted, ownerId: uuid }),
  ConfirmReservation: z.object({ ...roomReservation, attemptId: uuid, receiptId: uuid, ...money }),
  ReleaseReservation: z.object({ ...quoted, reason }),
  CancelConfirmedReservation: z.object({ ...roomReservation, cancellationId: uuid, expectedVersion: version }),
  ConfirmedReservationCancelled: z.object({
    ...roomReservation, cancellationId: uuid, version, observedAt: instant,
  }),
  ConfirmedReservationCancellationRejected: z.object({ ...roomReservation, cancellationId: uuid, reason }),
  PreparePayment: z.object({
    ...payment,
    ownerId: uuid,
    reservationId: uuid,
    ...money,
    holdExpiresAt: instant,
  }),
  ClosePaymentAttempt: z.object({ ...payment, reason }),
  RefundReceipt: z.object({
    ...booking,
    recoveryWorkflowId: uuid,
    receiptId: uuid,
    compensationKey: z.string().min(1).max(128),
    ...money,
    reason,
    reservationClosedProof: closedProof,
  }),
  RefundCancelledBooking: z.object({
    ...refund,
    ...money,
    refundPercent: z.union([z.literal(80), z.literal(100)]),
    cancellationId: uuid,
    reservationClosedProof: closedProof.extend({ closure: z.literal('RELEASED') }),
  }).omit({ refundId: true }),
  RoomHeld: z.object({
    ...quoted,
    ownerId: uuid,
    stay,
    guestCount,
    snapshot: z.object({
      nightlyPrices: z
        .array(z.object({ date: stayDate, amount: vnd }))
        .min(1)
        .max(30),
      totalAmount: vnd,
      currency: z.literal('VND'),
      nights: z.number().int().min(1).max(30),
    }),
    heldAt: instant,
    expiresAt: instant,
    reservationVersion: version,
  }),
  RoomHoldRejected: z.object({ ...quoted, reason }),
  ReservationConfirmed: z.object({
    ...reservation,
    confirmedAt: instant,
    reservationVersion: version,
  }),
  ReservationConfirmationRejected: z.object({
    ...roomReservation,
    currentStatus: reason,
    intentStatus: reason,
    reason,
    observedAt: instant,
    version,
  }),
  ReservationClosed: z.object({ ...roomReservation, closure, version, observedAt: instant }),
  ReservationReleaseRejected: z.object({
    ...roomReservation,
    currentStatus: z.literal('CONFIRMED'),
    reason: z.literal('NOT_RELEASABLE_CONFIRMED'),
    version,
  }),
  ReservationExpired: z.object({
    ...roomReservation,
    expiresAt: instant,
    expiredAt: instant,
    version,
  }),
  PaymentReady: z.object({
    ...payment,
    state: z.literal('AWAITING_TRANSFER'),
    holdExpiresAt: instant,
  }),
  PaymentPreparationRejected: z.object({
    ...payment,
    reason: z.enum(['DEADLINE_EXPIRED', 'INVALID_SNAPSHOT', 'ATTEMPT_CLOSED']),
  }),
  PaymentAttemptClosed: z.object({
    ...payment,
    instructionsClosed: z.literal(true),
    currentState: reason,
    allocationId: uuid.optional(),
    receiptId: uuid.optional(),
  }),
  PaymentSucceeded: z.object({
    ...receipt,
    ...money,
    bankTransactionAt: instant,
    observedAt: instant,
    allocationId: uuid,
  }),
  PaymentDeclined: z.object({
    ...payment,
    reason,
    source: z.literal('TEST_ADAPTER'),
    final: z.literal(true),
  }),
  ReceiptRequiresRefund: z.object({
    ...receipt,
    ...money,
    reason: z.literal('LATE_PAYMENT'),
    mappingState: reason,
  }),
  ReceiptReviewOpened: z.object({
    bookingId: uuid.optional(),
    attemptId: uuid.optional(),
    reviewId: uuid,
    reason,
  }),
  RefundPending: z.object({ ...refund, state: z.enum(['PENDING', 'UNKNOWN']) }),
  RefundSucceeded: z.object({
    ...refund,
    ...money,
    succeededAt: instant,
    providerRefundId: z.string(),
  }),
  RefundRequiresAttention: z.object({ ...refund, terminal: z.boolean(), safeReason: reason }),
};

type Def = typeof definitions;
export type MessageType = keyof Def;
export type Payload<T extends MessageType> = z.infer<Def[T]>;
export type Message<T extends MessageType = MessageType> = {
  [K in T]: Omit<Envelope, 'type' | 'payload'> & { type: `${K}.v1`; payload: Payload<K> };
}[T];
type Worker = Envelope['producer'];

export const messageRoutes: Record<
  MessageType,
  { producer: Worker; consumer: Worker; deadline?: true }
> = {
  HoldRoom: { producer: 'booking', consumer: 'inventory', deadline: true },
  ConfirmReservation: { producer: 'booking', consumer: 'inventory', deadline: true },
  ReleaseReservation: { producer: 'booking', consumer: 'inventory' },
  CancelConfirmedReservation: { producer: 'booking', consumer: 'inventory' },
  ConfirmedReservationCancelled: { producer: 'inventory', consumer: 'booking' },
  ConfirmedReservationCancellationRejected: { producer: 'inventory', consumer: 'booking' },
  PreparePayment: { producer: 'booking', consumer: 'payment', deadline: true },
  ClosePaymentAttempt: { producer: 'booking', consumer: 'payment' },
  RefundReceipt: { producer: 'booking', consumer: 'payment' },
  RefundCancelledBooking: { producer: 'booking', consumer: 'payment' },
  RoomHeld: { producer: 'inventory', consumer: 'booking' },
  RoomHoldRejected: { producer: 'inventory', consumer: 'booking' },
  ReservationConfirmed: { producer: 'inventory', consumer: 'booking' },
  ReservationConfirmationRejected: { producer: 'inventory', consumer: 'booking' },
  ReservationClosed: { producer: 'inventory', consumer: 'booking' },
  ReservationReleaseRejected: { producer: 'inventory', consumer: 'booking' },
  ReservationExpired: { producer: 'inventory', consumer: 'booking' },
  PaymentReady: { producer: 'payment', consumer: 'booking' },
  PaymentPreparationRejected: { producer: 'payment', consumer: 'booking' },
  PaymentAttemptClosed: { producer: 'payment', consumer: 'booking' },
  PaymentSucceeded: { producer: 'payment', consumer: 'booking' },
  PaymentDeclined: { producer: 'payment', consumer: 'booking' },
  ReceiptRequiresRefund: { producer: 'payment', consumer: 'booking' },
  ReceiptReviewOpened: { producer: 'payment', consumer: 'booking' },
  RefundPending: { producer: 'payment', consumer: 'booking' },
  RefundSucceeded: { producer: 'payment', consumer: 'booking' },
  RefundRequiresAttention: { producer: 'payment', consumer: 'booking' },
};

export function routeFor(type: string) {
  const name = type.slice(0, -3) as MessageType;
  if (!Object.hasOwn(definitions, name) || type !== name + '.v1')
    throw Error('Unknown message type');
  const route = messageRoutes[name];
  const command = route.producer === 'booking';
  return {
    ...route,
    name,
    exchange: command ? 'booking.commands.v1' : 'booking.results.v1',
    key: (command ? route.consumer : route.producer) + '.' + type,
  };
}

export function decode(value: unknown, worker?: Worker): Message {
  const input = envelope.parse(value);
  const route = routeFor(input.type);
  if (
    route.producer !== input.producer ||
    (worker && worker !== route.consumer) ||
    (route.deadline && !input.deadline)
  ) {
    throw Error('Invalid message route or deadline');
  }
  return { ...input, payload: definitions[route.name].parse(input.payload) } as Message;
}
