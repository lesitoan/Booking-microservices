import { Injectable } from '@nestjs/common';
import { calendarDays, projectAdminCalendar, projectCalendar } from '../../domain/availability';
import { timezone } from '../../domain/catalog';
import type { CalendarSearch } from './availability.dto';
import { AvailabilityRepository, type CalendarReservationRow } from './availability.repository';

@Injectable()
export class AvailabilityService {
  constructor(private readonly repository: AvailabilityRepository) {}

  calendar(query: CalendarSearch) {
    return this.readCalendar(query, projectCalendar);
  }

  adminCalendar(query: CalendarSearch) {
    return this.readCalendar(query, projectAdminCalendar);
  }

  private async readCalendar<T>(
    query: CalendarSearch,
    project: (days: string[], reservations: CalendarReservationRow[], observedAt: Date) => T,
  ) {
    const snapshot = await this.repository.read(query);
    const days = calendarDays(query.fromDate, query.toDate);
    return {
      data: {
        fromDate: query.fromDate, toDate: query.toDate, timezone,
        today: snapshot.today, observedAt: snapshot.observedAt.toISOString(),
        acceptingBookings: snapshot.acceptingBookings,
        rooms: snapshot.rooms.map(room => ({
          ...room,
          days: project(days, snapshot.reservations.filter(reservation => reservation.roomId === room.roomId), snapshot.observedAt),
        })),
      },
      meta: { page: query.page, pageSize: query.pageSize, total: snapshot.total },
    };
  }
}
