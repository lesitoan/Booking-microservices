"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Pagination } from "@/components/ui/pagination";
import { useBookingQuery } from "@/features/bookings/api/bookings-api";
import { BookingSummary } from "@/features/bookings/components/booking-summary";
import { bookingLabels } from "@/features/bookings/lib/status";
import { instantLabel } from "@/lib/format";
import {
  useAdminSagaQuery,
  useAdminSagasQuery,
  useRecoverAdminSagaMutation,
  type SagaFilter,
} from "../api/admin-operations-api";
import {
  AdminData,
  AdminHeading,
  AdminStatus,
  AdminTable,
  reasonLabel,
  shortId,
  statusLabel,
} from "../components/admin-ui";
import { ReasonAction } from "../components/reason-action";
import { AdminStayActions } from "../components/admin-stay-actions";
import { AdminStayList } from "../components/admin-stay-list";

const sagaStates = [
  "NEEDS_ATTENTION",
  "WAIT_HOLD",
  "WAIT_CUSTOMER_PAYMENT",
  "WAIT_PAYMENT",
  "WAIT_CONFIRM",
  "COMPENSATING",
  "WAIT_REFUND",
  "COMPLETED",
  "COMPENSATED",
  "FAILED",
] as const;
const sagaOptions = [
  { value: "all", label: "Tất cả" },
  ...sagaStates.map((value) => ({ value, label: statusLabel(value) })),
];
const recoverable = new Set<string>([
  "WAIT_HOLD",
  "WAIT_PAYMENT",
  "WAIT_CONFIRM",
  "COMPENSATING",
  "WAIT_REFUND",
  "NEEDS_ATTENTION",
]);
const stepNames: Record<string, string> = {
  "HoldRoom.v1": "Yêu cầu giữ phòng",
  "RoomHeld.v1": "Đã giữ phòng",
  "RoomHoldRejected.v1": "Từ chối giữ phòng",
  "PreparePayment.v1": "Chuẩn bị thanh toán",
  "PaymentReady.v1": "Đã có hướng dẫn thanh toán",
  "PaymentPreparationRejected.v1": "Không thể chuẩn bị thanh toán",
  "PaymentAttemptClosed.v1": "Đã đóng lượt thanh toán",
  "PaymentSucceeded.v1": "Đã nhận tiền",
  "PaymentDeclined.v1": "Thanh toán bị từ chối",
  "ConfirmReservation.v1": "Yêu cầu xác nhận phòng",
  "ReservationConfirmed.v1": "Đã xác nhận phòng",
  "ReservationConfirmationRejected.v1": "Xác nhận phòng bị từ chối",
  "ReleaseReservation.v1": "Yêu cầu giải phóng phòng",
  "CancelConfirmedReservation.v1": "Hủy phòng đã xác nhận",
  "ConfirmedReservationCancelled.v1": "Đã mở lại lịch phòng",
  "ConfirmedReservationCancellationRejected.v1": "Hủy phòng cần kiểm tra",
  "RefundCancelledBooking.v1": "Hoàn tiền cho đơn đã hủy",
  "ReservationClosed.v1": "Đã đóng lượt giữ",
  "ReservationReleaseRejected.v1": "Giải phóng phòng bị từ chối",
  "ReservationExpired.v1": "Lượt giữ phòng hết hạn",
  "ClosePaymentAttempt.v1": "Yêu cầu đóng lượt thanh toán",
  "ReceiptRequiresRefund.v1": "Giao dịch cần hoàn tiền",
  "ReceiptReviewOpened.v1": "Giao dịch cần kiểm tra",
  "RefundReceipt.v1": "Yêu cầu hoàn tiền",
  "RefundSucceeded.v1": "Đã hoàn tiền",
  "RefundPending.v1": "Đang chờ kết quả hoàn tiền",
  "RefundRequiresAttention.v1": "Hoàn tiền cần kiểm tra",
  CUSTOMER_CANCELLED: "Khách đã hủy yêu cầu",
  INVENTORY_CONFIRM_RECONCILED: "Đã đối chiếu xác nhận phòng",
  ADMIN_RECOVER: "Quản trị viên yêu cầu phục hồi",
};

const stayViews = [
  { value: "ALL", label: "Tất cả đơn" },
  { value: "ARRIVING_TODAY", label: "Khách đến hôm nay" },
  { value: "IN_HOUSE", label: "Đang lưu trú" },
  { value: "DEPARTING_TODAY", label: "Khách trả hôm nay" },
  { value: "CANCELLATION_REQUESTS", label: "Chờ duyệt hủy" },
] as const;

export function AdminBookings() {
  const [view, setView] = useState<(typeof stayViews)[number]["value"]>("ALL");
  return (
    <>
      <AdminHeading title="Đặt phòng" />
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Bộ lọc lưu trú"
      >
        {stayViews.map(({ value, label }) => (
          <Button
            key={value}
            aria-pressed={view === value}
            variant={view === value ? "primary" : "outline"}
            onClick={() => setView(value)}
          >
            {label}
          </Button>
        ))}
      </div>
      {view === "ALL" ? (
        <AllBookings />
      ) : (
        <AdminStayList key={view} view={view} />
      )}
    </>
  );
}

function AllBookings() {
  const [state, setState] = useState<SagaFilter>();
  const [page, setPage] = useState(1);
  const query = useAdminSagasQuery({ page, pageSize: 12, state });
  return (
    <>
      <Card className="space-y-4 border-[#dfe7f3]">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <Select
              label="Lọc theo trạng thái"
              value={state ?? "all"}
              onValueChange={(value) => {
                setState(sagaStates.find((state) => state === value));
                setPage(1);
              }}
              options={sagaOptions}
            />
          </div>
          <Button
            className="ml-auto"
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw aria-hidden />
            Tải lại
          </Button>
        </div>
        <AdminData
          data={query.currentData}
          error={query.error}
          retry={query.refetch}
        >
          {({ data, meta }) =>
            data.length ? (
              <>
                <AdminTable
                  columns={["Đơn đặt phòng", "Trạng thái", "Lý do", "Cập nhật"]}
                >
                  {data.map((saga) => (
                    <tr key={saga.sagaId}>
                      <td>
                        <Link
                          href={"/admin/bookings/" + saga.sagaId}
                          className="font-semibold text-primary hover:underline"
                        >
                          {shortId(saga.bookingId)}
                        </Link>
                      </td>
                      <td>
                        <AdminStatus state={saga.state} />
                      </td>
                      <td>{reasonLabel(saga.reasonCode)}</td>
                      <td className="whitespace-nowrap">
                        {instantLabel(saga.updatedAt)}
                      </td>
                    </tr>
                  ))}
                </AdminTable>
                <Pagination
                  {...meta}
                  onChange={setPage}
                  label="Phân trang đơn đặt"
                />
              </>
            ) : (
              <p className="py-4 text-sm text-muted">
                Chưa có đơn đặt phòng phù hợp.
              </p>
            )
          }
        </AdminData>
      </Card>
    </>
  );
}

export function AdminSagaDetail({ id }: { id: string }) {
  const query = useAdminSagaQuery(id);
  const [recover] = useRecoverAdminSagaMutation();
  return (
    <>
      <Link
        href="/admin/bookings"
        className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft size={16} aria-hidden /> Đặt phòng
      </Link>
      <AdminHeading
        title="Tiến trình đặt phòng"
        action={
          <Button
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw aria-hidden />
            Tải lại
          </Button>
        }
      />
      <AdminData
        data={query.currentData}
        error={query.error}
        retry={query.refetch}
      >
        {(saga) => (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
            <div className="space-y-4">
              <Card className="space-y-3 border-[#dfe7f3] text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold">
                    Đơn {shortId(saga.bookingId)}
                  </h2>
                  <AdminStatus state={saga.state} />
                </div>
                <Link
                  href={"/admin/bookings/by-booking/" + saga.bookingId}
                  className="block font-medium text-primary hover:underline"
                >
                  Xem chi tiết kỳ lưu trú
                </Link>
                <dl className="space-y-2">
                  <div>
                    <dt className="text-muted">Mã đơn</dt>
                    <dd className="break-all font-mono text-xs">
                      {saga.bookingId}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Hạn bước hiện tại</dt>
                    <dd>{saga.deadline ? instantLabel(saga.deadline) : "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Lý do</dt>
                    <dd>{reasonLabel(saga.reasonCode)}</dd>
                  </div>
                </dl>
                {recoverable.has(saga.state) && (
                  <ReasonAction
                    key={saga.version}
                    scope={
                      "admin:saga:recover:" + saga.sagaId + ":" + saga.version
                    }
                    label="Yêu cầu phục hồi"
                    description="Booking sẽ tiếp tục xử lý hoặc gửi lại lệnh theo bước hiện tại của đơn."
                    success="Đã tiếp nhận yêu cầu phục hồi."
                    onSubmit={(reason, key) =>
                      recover({
                        id,
                        expectedVersion: saga.version,
                        reason,
                        key,
                      }).unwrap()
                    }
                  />
                )}
              </Card>
              {!!saga.recovery?.length && (
                <Card className="space-y-3 border-[#dfe7f3]">
                  <h2 className="text-lg font-semibold">Xử lý bù</h2>
                  {saga.recovery.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 border-t border-border-strong pt-2 text-sm"
                    >
                      <Link
                        href={
                          item.refundId
                            ? "/admin/payments/refunds/" + item.refundId
                            : "/admin/payments/receipts/" + item.receiptId
                        }
                        className="font-medium text-primary hover:underline"
                      >
                        {item.refundId
                          ? "Hoàn tiền " + shortId(item.refundId)
                          : "Giao dịch " + shortId(item.receiptId)}
                      </Link>
                      <AdminStatus state={item.state} />
                    </div>
                  ))}
                </Card>
              )}
            </div>
            <Card className="min-w-0 space-y-4 border-[#dfe7f3]">
              <h2 className="text-lg font-semibold">Lịch sử xử lý</h2>
              {saga.timeline?.length ? (
                <ol className="ml-2 space-y-4 border-l border-[#dce5f2]">
                  {saga.timeline.map((step, index) => (
                    <li key={step.messageId ?? index} className="relative pl-5">
                      <span
                        className="absolute top-1.5 -left-[5px] size-2.5 rounded-full bg-primary"
                        aria-hidden
                      />
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                        <span
                          className="text-sm font-medium"
                          title={stepNames[step.kind] ? undefined : step.kind}
                        >
                          {stepNames[step.kind] ??
                            "Bước xử lý chưa được phân loại"}
                        </span>
                        <span className="text-xs leading-5 text-muted">
                          {instantLabel(step.recordedAt)}
                        </span>
                      </div>
                      {step.messageId && (
                        <p className="mt-0.5 font-mono text-xs break-all text-muted">
                          {step.messageId}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted">Chưa có bước xử lý nào.</p>
              )}
            </Card>
          </div>
        )}
      </AdminData>
    </>
  );
}

export function AdminBookingDetail({ id }: { id: string }) {
  const query = useBookingQuery(id, {
    pollingInterval: 5000,
    skipPollingIfUnfocused: true,
  });
  return (
    <>
      <Link
        href="/admin/bookings"
        className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft size={16} aria-hidden /> Đặt phòng
      </Link>
      <AdminHeading title={"Đơn " + shortId(id)} />
      <AdminData
        data={query.currentData}
        error={query.error}
        retry={query.refetch}
      >
        {(booking) => (
          <div className="grid max-w-4xl gap-4 lg:grid-cols-2">
            <Card className="space-y-3 text-sm">
              <h2 className="text-lg font-semibold">
                {bookingLabels[booking.state] ?? statusLabel(booking.state)}
              </h2>
              <p className="font-mono text-xs break-all text-muted">{id}</p>
              <p>Ngày tạo {instantLabel(booking.createdAt)}</p>
              {booking.reasonCode && <p>{reasonLabel(booking.reasonCode)}</p>}
              {booking.holdExpiresAt && (
                <p>Hạn giữ {instantLabel(booking.holdExpiresAt)}</p>
              )}
              {booking.confirmedAt && (
                <p>Xác nhận lúc {instantLabel(booking.confirmedAt)}</p>
              )}
            </Card>
            <BookingSummary booking={booking} />
            <AdminStayActions booking={booking} />
          </div>
        )}
      </AdminData>
    </>
  );
}
