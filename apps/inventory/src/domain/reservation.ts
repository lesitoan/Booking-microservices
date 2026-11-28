export const holdSeconds = 600;

export type IntentState = 'HELD' | 'CLOSED' | 'REJECTED' | 'CONFIRMED';
export type ReservationState = 'HELD' | 'CONFIRMED' | 'RELEASED' | 'EXPIRED';
export type ClosureKind = 'RELEASED' | 'EXPIRED' | 'CLOSED_BEFORE_HOLD' | 'ALREADY_CLOSED';

export type ReservationIntentProps = {
  id: string;
  room_id: string;
  quote_id: string;
  booking_id: string;
  state: IntentState;
  version: number;
  correlation_id: string;
  updated_at: Date;
};

export type ReservationProps = {
  id: string;
  state: ReservationState;
  check_in: string;
  check_out: string;
  expires_at: Date;
  held_at: Date;
  updated_at: Date;
  confirmed_at: Date | null;
};

export type ReservationIdentityKeys = {
  reservationId: string;
  roomId: string;
  bookingId: string;
  quoteId?: string;
};

export type HoldQuoteCandidate = {
  ownerId: string;
  expiresAt: Date;
  guestCount: number;
};

export type HoldRejectionReason =
  | 'INTENT_CLOSED'
  | 'QUOTE_EXPIRED'
  | 'ROOM_INACTIVE'
  | 'PROPERTY_NOT_ACCEPTING_BOOKINGS'
  | 'CAPACITY_EXCEEDED'
  | 'QUOTE_ALREADY_USED'
  | 'ROOM_UNAVAILABLE';

export function expired(expiresAt: Date, now: Date): boolean {
  return expiresAt.getTime() <= now.getTime();
}

export function sameReservationIdentity(
  previous: ReservationIntentProps,
  keys: ReservationIdentityKeys,
): boolean {
  return (
    previous.booking_id === keys.bookingId &&
    previous.room_id === keys.roomId &&
    (!keys.quoteId || previous.quote_id === keys.quoteId)
  );
}

export class ReservationAggregate {
  static computeHoldExpiry(now: Date): Date {
    return new Date(now.getTime() + holdSeconds * 1000);
  }

  static evaluatePreHoldChecks(input: {
    hasPreviousIntent: boolean;
    quote: HoldQuoteCandidate | undefined;
    requestedOwnerId: string;
    now: Date;
    commandDeadline: Date;
    roomActive: boolean | undefined;
    acceptingBookings: boolean | undefined;
  }): { rejected: true; reason: HoldRejectionReason; storeIntent: boolean } | { rejected: false } {
    if (input.hasPreviousIntent) {
      return { rejected: true, reason: 'INTENT_CLOSED', storeIntent: false };
    }
    if (!input.quote || input.quote.ownerId !== input.requestedOwnerId) {
      return { rejected: true, reason: 'QUOTE_EXPIRED', storeIntent: true };
    }
    if (expired(input.quote.expiresAt, input.now) || expired(input.commandDeadline, input.now)) {
      return { rejected: true, reason: 'QUOTE_EXPIRED', storeIntent: true };
    }
    if (!input.roomActive) {
      return { rejected: true, reason: 'ROOM_INACTIVE', storeIntent: true };
    }
    if (!input.acceptingBookings) {
      return { rejected: true, reason: 'PROPERTY_NOT_ACCEPTING_BOOKINGS', storeIntent: true };
    }
    return { rejected: false };
  }

  static evaluateCapacity(
    guestCount: number,
    roomCapacity: number,
  ): HoldRejectionReason | undefined {
    return guestCount > roomCapacity ? 'CAPACITY_EXCEEDED' : undefined;
  }

  static evaluateConfirm(input: {
    previous: ReservationIntentProps | undefined;
    current: ReservationProps | undefined;
    keys: ReservationIdentityKeys;
    now: Date;
    commandDeadline: Date;
    quoteTotalAmount: string | undefined;
    paidAmount: string;
  }):
    | { outcome: 'IDEMPOTENT_CONFIRMED'; confirmedAt: Date; version: number }
    | { outcome: 'CONFIRM_NOW'; confirmedAt: Date; nextVersion: number }
    | {
        outcome: 'REJECTED';
        reason: string;
        currentStatus: string;
        intentStatus: string;
        version: number;
      } {
    const { previous, current, keys, now, commandDeadline, quoteTotalAmount, paidAmount } = input;
    const buildRejection = (reason: string) => ({
      outcome: 'REJECTED' as const,
      reason,
      currentStatus: current?.state ?? 'MISSING',
      intentStatus:
        current || (previous && sameReservationIdentity(previous, keys))
          ? previous!.state
          : 'MISSING',
      version: current && previous ? previous.version : 1,
    });

    if (!current || !previous) return buildRejection('RESERVATION_NOT_FOUND');
    if (current.state === 'CONFIRMED') {
      return {
        outcome: 'IDEMPOTENT_CONFIRMED',
        confirmedAt: current.confirmed_at!,
        version: previous.version,
      };
    }
    if (current.state !== 'HELD' || expired(current.expires_at, now)) {
      return buildRejection('HOLD_EXPIRED');
    }
    if (expired(commandDeadline, now)) {
      return buildRejection('DEADLINE_EXPIRED');
    }
    if (quoteTotalAmount !== paidAmount) {
      return buildRejection('INVALID_PAYMENT_PROOF');
    }
    return {
      outcome: 'CONFIRM_NOW',
      confirmedAt: now,
      nextVersion: previous.version + 1,
    };
  }

  static evaluateCancelConfirmed(input: {
    previous: ReservationIntentProps | undefined;
    current: ReservationProps | undefined;
    keys: ReservationIdentityKeys;
    correlationId: string;
    expectedVersion: number;
  }): { allowed: true; nextVersion: number } | { allowed: false; reason: 'CONFIRMED_RESERVATION_MISMATCH' } {
    const { previous, current, keys, correlationId, expectedVersion } = input;
    if (
      !previous ||
      !current ||
      !sameReservationIdentity(previous, keys) ||
      previous.correlation_id !== correlationId ||
      previous.state !== 'CONFIRMED' ||
      current.state !== 'CONFIRMED' ||
      previous.version !== expectedVersion
    ) {
      return { allowed: false, reason: 'CONFIRMED_RESERVATION_MISMATCH' };
    }
    return { allowed: true, nextVersion: previous.version + 1 };
  }

  static evaluateRelease(input: {
    previous: ReservationIntentProps | undefined;
    current: ReservationProps | undefined;
    keys: ReservationIdentityKeys & { quoteId: string };
  }):
    | { outcome: 'CLOSED_BEFORE_HOLD'; closure: 'CLOSED_BEFORE_HOLD'; version: 1 }
    | { outcome: 'REJECTED_CONFIRMED'; version: number }
    | {
        outcome: 'RELEASE_OR_CLOSE';
        closure: ClosureKind;
        shouldReleaseReservation: boolean;
        shouldCloseIntent: boolean;
        nextVersion: number;
      } {
    const { previous, current, keys } = input;
    if (!previous) {
      return { outcome: 'CLOSED_BEFORE_HOLD', closure: 'CLOSED_BEFORE_HOLD', version: 1 };
    }
    if (!sameReservationIdentity(previous, keys)) {
      throw new Error('Intent identity mismatch');
    }
    if (current?.state === 'CONFIRMED') {
      return { outcome: 'REJECTED_CONFIRMED', version: previous.version };
    }
    const shouldReleaseReservation = current?.state === 'HELD';
    const closure: ClosureKind = shouldReleaseReservation
      ? 'RELEASED'
      : current?.state === 'EXPIRED'
        ? 'EXPIRED'
        : 'ALREADY_CLOSED';
    const shouldCloseIntent = previous.state !== 'CLOSED';
    return {
      outcome: 'RELEASE_OR_CLOSE',
      closure,
      shouldReleaseReservation,
      shouldCloseIntent,
      nextVersion: shouldCloseIntent ? previous.version + 1 : previous.version,
    };
  }
}
