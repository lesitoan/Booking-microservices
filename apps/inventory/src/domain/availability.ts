export const calendarMaxDays = 42;
export type AvailabilityStatus = 'AVAILABLE' | 'HELD' | 'BOOKED';
export type CalendarReservation = {
  checkIn: string;
  checkOut: string;
  state: string;
  expiresAt: string | Date | null;
};

export function calendarDays(fromDate: string, toDate: string): string[] {
  const from = Date.parse(fromDate);
  const count = (Date.parse(toDate) - from) / 86400000;
  if (!Number.isInteger(count) || count < 1 || count > calendarMaxDays) {
    throw new Error('Calendar range must contain 1 to 42 nights.');
  }
  return Array.from({ length: count }, (_, index) =>
    new Date(from + index * 86400000).toISOString().slice(0, 10),
  );
}

function calendarOccupancy<T extends CalendarReservation>(
  days: string[],
  reservations: T[],
  observedAt: Date,
) {
  const effective = reservations.filter(
    (reservation) =>
      reservation.state === 'CONFIRMED' ||
      (reservation.state === 'HELD' &&
        reservation.expiresAt !== null &&
        new Date(reservation.expiresAt).getTime() > observedAt.getTime()),
  );
  return days.map((date) => {
    const overlapping = effective.filter(
      (reservation) => reservation.checkIn <= date && date < reservation.checkOut,
    );
    const confirmed = overlapping.find((reservation) => reservation.state === 'CONFIRMED');
    const status: AvailabilityStatus = confirmed ? 'BOOKED' : overlapping.length ? 'HELD' : 'AVAILABLE';
    return { date, status, reservation: confirmed ?? overlapping[0] };
  });
}

export function projectCalendar(days: string[], reservations: CalendarReservation[], observedAt: Date) {
  return calendarOccupancy(days, reservations, observedAt).map(({ date, status }) => ({ date, status }));
}

export function projectAdminCalendar(
  days: string[],
  reservations: (CalendarReservation & { bookingId: string })[],
  observedAt: Date,
) {
  return calendarOccupancy(days, reservations, observedAt).map(({ date, status, reservation }) => ({
    date, status, bookingId: reservation?.bookingId ?? null,
  }));
}
