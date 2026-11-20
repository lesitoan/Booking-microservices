import { Injectable } from '@nestjs/common';
import { calendarDays, projectCalendar } from '../../domain/availability';
import { timezone } from '../../domain/catalog';
import type { CalendarSearch } from './availability.dto';
import { AvailabilityRepository } from './availability.repository';

@Injectable()
export class AvailabilityService {
  constructor(private readonly repository: AvailabilityRepository) {}
  async calendar(query: CalendarSearch) {
    const snapshot = await this.repository.read(query);
    const days = calendarDays(query.fromDate, query.toDate);
    return {
      data: {
        fromDate: query.fromDate, toDate: query.toDate, timezone,
        today: snapshot.today, observedAt: snapshot.observedAt.toISOString(),
        acceptingBookings: snapshot.acceptingBookings,
        rooms: snapshot.rooms.map(room => ({ ...room, days: projectCalendar(days,
          snapshot.reservations.filter(reservation => reservation.roomId === room.roomId), snapshot.observedAt) })),
      },
      meta: { page: query.page, pageSize: query.pageSize, total: snapshot.total },
    };
  }
}
