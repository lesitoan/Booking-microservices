import type { BookingState } from '../contracts/booking';

export type SagaState =
  | 'WAIT_HOLD'
  | 'WAIT_CUSTOMER_PAYMENT'
  | 'WAIT_PAYMENT'
  | 'WAIT_CONFIRM'
  | 'COMPENSATING'
  | 'WAIT_REFUND'
  | 'COMPLETED'
  | 'COMPENSATED'
  | 'FAILED'
  | 'NEEDS_ATTENTION';

export type QuoteSnapshot = {
  quoteId: string;
  roomId: string;
  roomCode?: string;
  ownerId: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  nights: number;
  nightlyPrices: { date: string; amount: string }[];
  totalAmount: string;
  currency: 'VND';
  expiresAt: string;
  availabilityGuaranteed: false;
};

export function allowedActions(state: BookingState, hasAttempt: boolean): string[] {
  switch (state) {
    case 'PENDING_HOLD':
      return ['VIEW', 'CANCEL'];
    case 'AWAITING_PAYMENT':
      return ['VIEW', 'PAY', 'CANCEL'];
    case 'PAYMENT_PROCESSING':
    case 'CONFIRMING':
      return hasAttempt ? ['VIEW', 'VIEW_PAYMENT'] : ['VIEW'];
    case 'FAILED':
    case 'CANCELLED':
      return ['VIEW', 'CREATE_NEW_BOOKING'];
    case 'CONFIRMED':
    case 'REFUND_PENDING':
    case 'MANUAL_REVIEW':
      return hasAttempt ? ['VIEW', 'VIEW_PAYMENT'] : ['VIEW'];
    default:
      return ['VIEW'];
  }
}
