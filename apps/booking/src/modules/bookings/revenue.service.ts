import { Inject, Injectable } from '@nestjs/common';
import type { z } from 'zod';
import type { revenueSearch } from '../../contracts/booking';
import { DATABASE, type Database } from '../../platform/database';

const timezone = 'Asia/Ho_Chi_Minh';
const interval = { day: '1 day', week: '1 week', month: '1 month' } as const;
type RevenuePeriod = {
  periodStart: string;
  bookingCount: number;
  cancelledCount: number;
  grossAmount: string;
  refundDueAmount: string;
  refundedAmount: string;
};

@Injectable()
export class RevenueService {
  constructor(@Inject(DATABASE) private readonly database: Database) {}

  async read(query: z.infer<typeof revenueSearch>) {
    const { fromDate, toDate, groupBy } = query;
    const { rows } = await this.database.query<RevenuePeriod>(
      `WITH booked AS (
        SELECT date_trunc($3::text, b.created_at AT TIME ZONE $5::text) AS bucket,
          count(*)::int AS bookings, count(c.id)::int AS cancelled,
          sum((b.snapshot->>'totalAmount')::bigint) AS gross,
          sum(c.refund_amount) AS refund_due,
          sum(c.refund_amount) FILTER (WHERE c.refund_state='SUCCEEDED') AS refunded
        FROM bookings b
        LEFT JOIN booking_cancellations c
          ON c.booking_id=b.id AND c.status='APPROVED' AND b.state='CANCELLED'
        WHERE b.confirmed_at IS NOT NULL
          AND b.created_at >= ($1::date::timestamp AT TIME ZONE $5::text)
          AND b.created_at < (($2::date + 1)::timestamp AT TIME ZONE $5::text)
        GROUP BY 1
      )
      SELECT p.bucket::date::text AS "periodStart",
        COALESCE(b.bookings, 0) AS "bookingCount",
        COALESCE(b.cancelled, 0) AS "cancelledCount",
        COALESCE(b.gross, 0)::text AS "grossAmount",
        COALESCE(b.refund_due, 0)::text AS "refundDueAmount",
        COALESCE(b.refunded, 0)::text AS "refundedAmount"
      FROM generate_series(
        date_trunc($3::text, $1::date::timestamp),
        date_trunc($3::text, $2::date::timestamp),
        $4::interval
      ) AS p(bucket)
      LEFT JOIN booked b USING (bucket)
      ORDER BY p.bucket`,
      [fromDate, toDate, groupBy, interval[groupBy], timezone],
    );

    const totals = { bookingCount: 0, cancelledCount: 0, gross: 0n, refundDue: 0n, refunded: 0n };
    const periods = rows.map((row) => {
      const gross = BigInt(row.grossAmount);
      const refundDue = BigInt(row.refundDueAmount);
      const refunded = BigInt(row.refundedAmount);
      totals.bookingCount += row.bookingCount;
      totals.cancelledCount += row.cancelledCount;
      totals.gross += gross;
      totals.refundDue += refundDue;
      totals.refunded += refunded;
      return { ...row, netAmount: (gross - refundDue).toString() };
    });
    return {
      ...query, timezone, currency: 'VND' as const, periods,
      totals: {
        bookingCount: totals.bookingCount, cancelledCount: totals.cancelledCount,
        grossAmount: totals.gross.toString(), refundDueAmount: totals.refundDue.toString(),
        refundedAmount: totals.refunded.toString(), netAmount: (totals.gross - totals.refundDue).toString(),
      },
    };
  }
}
