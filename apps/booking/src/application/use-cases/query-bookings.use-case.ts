import { BookingAggregate, type BookingState } from '../../domain/booking';
import { cancellationRefundAmount, customerRefundPercent } from '../../domain/stay';
import type { BookingRepositoryPort } from '../ports/booking-repository.port';
import type { CancellationRepositoryPort } from '../ports/cancellation-repository.port';
import type { RecoveryRepositoryPort } from '../ports/recovery-repository.port';
import type { UnitOfWorkPort } from '../ports/unit-of-work.port';

export class QueryBookingsUseCase {
  constructor(
    private readonly bookings: BookingRepositoryPort,
    private readonly recoveries: RecoveryRepositoryPort,
    private readonly cancellations: CancellationRepositoryPort,
    private readonly uow: UnitOfWorkPort,
  ) {}

  async detail(id: string, ownerId?: string) {
    const booking = new BookingAggregate(await this.bookings.findById(id));
    if (ownerId) booking.assertOwnedBy(ownerId);
    const overview = booking.projectOverview();
    const [refunds, request, at] = await Promise.all([
      this.recoveries.listByBookingId(id),
      this.cancellations.findLatest(id),
      this.uow.now(),
    ]);
    const record = booking.props;
    const pendingCancellation = request?.status === 'PENDING';
    const preArrival = record.state === 'CONFIRMED' && !record.checked_in_at;
    const refundPercent =
      preArrival && record.receipt_id && !pendingCancellation
        ? customerRefundPercent(record.scheduled_check_in_at, at)
        : null;
    const stay = {
      cancellation: request
        ? {
            cancellationId: request.id,
            source: request.source,
            status: request.status,
            reason: request.reason,
            requestedAt: request.requested_at,
            refundPercent: request.refund_percent,
            refundAmount: request.refund_amount,
            refundState: request.refund_state,
            refundId: request.refund_id,
            decidedAt: request.decided_at,
            decisionReason: request.decision_reason,
          }
        : null,
      customerRefund:
        refundPercent !== null
          ? {
              percent: refundPercent,
              amount: cancellationRefundAmount(record.snapshot.totalAmount, refundPercent),
            }
          : null,
      checkInCode:
        ownerId && preArrival && !pendingCancellation && at < record.scheduled_check_out_at
          ? record.check_in_code
          : null,
      adminActions: ownerId
        ? []
        : [
            ...(preArrival && pendingCancellation ? ['DECIDE_CANCELLATION'] : []),
            ...(preArrival && !pendingCancellation ? ['CANCEL'] : []),
            ...(preArrival &&
            !pendingCancellation &&
            at >= record.scheduled_check_in_at &&
            at < record.scheduled_check_out_at
              ? ['CHECK_IN']
              : []),
            ...(record.state === 'CONFIRMED' && record.checked_in_at && !record.checked_out_at
              ? ['CHECK_OUT']
              : []),
          ],
    };
    return {
      ...overview,
      stay,
      financialSummary: { ...overview.financialSummary, refunds },
    };
  }

  async list(ownerId: string, query: { state?: BookingState; page: number; pageSize: number }) {
    const { items, total } = await this.bookings.listByOwner(ownerId, query);
    return {
      items: items.map((entry) => new BookingAggregate(entry).projectOverview()),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }
}
