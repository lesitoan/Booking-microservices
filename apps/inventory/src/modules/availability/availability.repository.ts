import { Inject, Injectable } from '@nestjs/common';
import { DATABASE, type Database } from '../../platform/database';
import { ApiError } from '../../platform/http';
import { timezone } from '../../domain/catalog';
import type { CalendarReservation } from '../../domain/availability';
import type { CalendarSearch } from './availability.dto';

type CalendarRoom = { roomId: string; code: string; capacity: number };
export type CalendarReservationRow = CalendarReservation & { roomId: string; bookingId: string };

@Injectable()
export class AvailabilityRepository {
  constructor(@Inject(DATABASE) private readonly database: Database) {}

  read(query: CalendarSearch) {
    return this.database.transaction(async transaction => {
      await transaction.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
      const { rows: [snapshot] } = await transaction.query<{
        observedAt: Date; today: string; acceptingBookings: boolean;
      }>('SELECT CURRENT_TIMESTAMP AS "observedAt", (CURRENT_TIMESTAMP AT TIME ZONE $1)::date::text AS today, ' +
        'accepting_bookings AS "acceptingBookings" FROM property_profile WHERE singleton', [timezone]);
      if (!snapshot) throw new ApiError(503, 'PROPERTY_UNAVAILABLE', 'Property configuration is unavailable.');
      const { rows: [page] } = await transaction.query<{ rooms: CalendarRoom[]; total: number }>(
        'WITH eligible AS MATERIALIZED (' +
        'SELECT id AS "roomId", code, capacity FROM rooms WHERE active AND ($3::uuid IS NULL OR id = $3)) ' +
        'SELECT (SELECT count(*)::int FROM eligible) AS total, ' +
        "coalesce(jsonb_agg(to_jsonb(selected) ORDER BY selected.code, selected.\"roomId\"), '[]') AS rooms " +
        'FROM (SELECT * FROM eligible ORDER BY code, "roomId" LIMIT $1 OFFSET $2) selected',
        [query.pageSize, (query.page - 1) * query.pageSize, query.roomId ?? null]);
      const { rows: reservations } = await transaction.query<CalendarReservationRow>(
        'SELECT r.room_id AS "roomId", i.booking_id AS "bookingId", r.check_in::text AS "checkIn", ' +
        'r.check_out::text AS "checkOut", r.state, r.expires_at AS "expiresAt" ' +
        'FROM reservations r JOIN reservation_intents i ON i.id=r.id ' +
        'WHERE r.room_id=ANY($1::uuid[]) AND r.stay && daterange($2::date,$3::date,\'[)\') ' +
        "AND (r.state='CONFIRMED' OR (r.state='HELD' AND r.expires_at>$4))",
        [page.rooms.map(room => room.roomId), query.fromDate, query.toDate, snapshot.observedAt]);
      return { ...snapshot, ...page, reservations };
    });
  }
}
