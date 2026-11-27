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
