import { DomainError } from './errors';

export const quoteLifetimeSeconds = 120;
export const stayMaxNights = 30;
export const stayAdvanceDays = 365;
export const adminRangeMaxNights = 90;
export const timezone = 'Asia/Ho_Chi_Minh';

export function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / 86400000;
}

export function validStay(checkIn: string, checkOut: string, today: string): boolean {
  const nights = daysBetween(checkIn, checkOut);
  const daysAhead = daysBetween(today, checkIn);
  return nights >= 1 && nights <= stayMaxNights && daysAhead >= 0 && daysAhead <= stayAdvanceDays;
}

export function assertAdminDateRange(range: { fromDate: string; toDate: string }): void {
  const length = daysBetween(range.fromDate, range.toDate);
  if (length < 1 || length > adminRangeMaxNights) {
    throw new DomainError(422, 'INVALID_STAY', 'Expected a range of 1 to 90 days.');
  }
}

export type Quote = {
  quoteId: string;
  roomId: string;
  roomCode?: string;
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

export class QuotePricingPolicy {
  static validateStayAndRoom(input: {
    checkIn: string;
    checkOut: string;
    today: string;
    acceptingBookings: boolean;
    roomActive: boolean;
    guestCount: number;
    roomCapacity: number;
  }): void {
    if (!validStay(input.checkIn, input.checkOut, input.today)) {
      throw new DomainError(422, 'INVALID_STAY', 'Stay dates are outside the booking window.');
    }
    if (!input.acceptingBookings) {
      throw new DomainError(
        409,
        'PROPERTY_NOT_ACCEPTING_BOOKINGS',
        'Property has paused new bookings.',
      );
    }
    if (!input.roomActive) {
      throw new DomainError(409, 'ROOM_INACTIVE', 'Room is not active.');
    }
    if (input.guestCount > input.roomCapacity) {
      throw new DomainError(409, 'CAPACITY_EXCEEDED', 'Room capacity would be exceeded.');
    }
  }

  static buildQuote(input: {
    quoteId: string;
    roomId: string;
    roomCode: string;
    basePrice: string;
    checkIn: string;
    checkOut: string;
    guestCount: number;
    overrides: { date: string; amount: string }[];
    now: Date;
  }): Quote {
    const overrideMap = new Map(input.overrides.map((price) => [price.date, price.amount]));
    const nights = daysBetween(input.checkIn, input.checkOut);
    const nightlyPrices = Array.from({ length: nights }, (_, offset) => {
      const date = new Date(Date.parse(input.checkIn) + offset * 86400000)
        .toISOString()
        .slice(0, 10);
      return { date, amount: overrideMap.get(date) ?? input.basePrice };
    });
    const totalAmount = nightlyPrices
      .reduce((sum, price) => sum + BigInt(price.amount), 0n)
      .toString();
    const expiresAt = new Date(input.now.getTime() + quoteLifetimeSeconds * 1000).toISOString();
    return {
      quoteId: input.quoteId,
      roomId: input.roomId,
      roomCode: input.roomCode,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      guestCount: input.guestCount,
      nights,
      nightlyPrices,
      totalAmount,
      currency: 'VND',
      expiresAt,
      availabilityGuaranteed: false,
    };
  }

  static assertNotExpired(expiresAt: Date, now: Date): void {
    if (expiresAt <= now) {
      throw new DomainError(409, 'QUOTE_EXPIRED', 'Quote has expired.');
    }
  }
}
