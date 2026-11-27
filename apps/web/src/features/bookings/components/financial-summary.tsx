import { skipToken } from "@reduxjs/toolkit/query";
import { ChevronDown } from "lucide-react";
import type { Booking } from "../api/bookings-api";
import { usePaymentQuery } from "@/features/payments/api/payments-api";
import type { components } from "@/types/api.generated";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { instantLabel, money } from "@/lib/format";

type Transaction = components["schemas"]["payment_ReconciliationTransaction"];
type Refund = NonNullable<Booking["financialSummary"]["refunds"]>[number];

const refundLabels: Record<string, string> = {
  WAIT_CLOSE: "Đang chuẩn bị hoàn tiền",
  REFUND_PENDING: "Đang hoàn tiền",
  INTENT_STORED: "Đã ghi nhận yêu cầu hoàn",
  SUBMITTING: "Đang gửi yêu cầu hoàn",
  REQUESTED: "Đã yêu cầu hoàn",
  PENDING: "Đang hoàn tiền",
  PROCESSING: "Đang xử lý",
  UNKNOWN: "Chờ xác minh kết quả hoàn tiền",
  COMPLETED: "Đã hoàn tiền",
  SUCCEEDED: "Đã hoàn tiền",
  FAILED: "Hoàn tiền cần hỗ trợ",
  REJECTED: "Hoàn tiền bị từ chối",
  MANUAL_REVIEW: "Hoàn tiền cần hỗ trợ",
  TERMINAL_REVIEW: "Hoàn tiền cần hỗ trợ",
};
const reasonLabels: Record<string, string> = {
  AMOUNT_MISMATCH: "Sai số tiền",
  EXTRA_PAYMENT: "Chuyển tiền thêm",
  LATE_PAYMENT: "Chuyển tiền sau hạn",
  ID_MAPPING_REVIEW: "Cần xác minh giao dịch",
  REFUND_FINAL_FAILURE: "Hoàn tiền thất bại",
  REFUND_UNCERTAIN: "Chưa xác định được kết quả hoàn tiền",
};
const reasonLabel = (reason: string) =>
  reasonLabels[reason] ?? "Cần kiểm tra giao dịch";

function TransactionDetails({
  transaction,
  expectedAmount,
  refund,
}: {
  transaction: Transaction;
  expectedAmount: string;
  refund?: Refund | null;
}) {
  const { amount, bankTransactionAt, disposition, reviews } = transaction;
  const hasOpenReview = reviews.some((review) => review.state === "OPEN");
  const reviewsResolved =
    reviews.length > 0 && reviews.every((review) => review.state === "RESOLVED");
  const reasons = [
    ...new Set([
      ...(disposition === "ALLOCATED" ? [] : [disposition]),
      ...reviews.map((review) => review.reason),
    ]),
  ];
  const status = refund
    ? (refundLabels[refund.state] ?? "Đang cập nhật trạng thái hoàn tiền")
    : hasOpenReview
      ? "Chờ cơ sở kiểm tra"
      : reviewsResolved
        ? "Đã đối soát"
        : "Chờ xử lý";
  const settled = refund
    ? ["SUCCEEDED", "COMPLETED"].includes(refund.state)
    : reviewsResolved;

  return (
    <details className="group border border-border">
      <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-2 p-3 text-sm hover:bg-background focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
        <span className="font-medium tabular-nums">{money(amount)}</span>
        <span className="flex-1 text-muted">
          {reasons.length ? reasonLabel(reasons[0]) : "Hoàn tiền"}
        </span>
        <Badge tone={settled ? "success" : "warning"}>{status}</Badge>
        <ChevronDown
          size={16}
          className="shrink-0 text-muted group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <dl className="space-y-2 border-t border-border p-3 text-sm">
        <div className="flex flex-wrap justify-between gap-2">
          <dt className="text-muted">Thời điểm chuyển khoản</dt>
          <dd>{instantLabel(bankTransactionAt)}</dd>
        </div>
        {reasons.includes("AMOUNT_MISMATCH") && (
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-muted">Số tiền cần thanh toán</dt>
            <dd className="tabular-nums">{money(expectedAmount)}</dd>
          </div>
        )}
        {reasons.length > 0 && (
          <div className="flex flex-wrap justify-between gap-2">
            <dt className="text-muted">Lý do cần kiểm tra</dt>
            <dd>{[...new Set(reasons.map(reasonLabel))].join(" · ")}</dd>
          </div>
        )}
        {refund && (
          <>
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted">
                {settled ? "Số tiền đã hoàn" : "Số tiền yêu cầu hoàn"}
              </dt>
              <dd className="tabular-nums">{money(refund.amount)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted">Cập nhật hoàn tiền</dt>
              <dd>{instantLabel(refund.updatedAt)}</dd>
            </div>
          </>
        )}
      </dl>
    </details>
  );
}

export function FinancialSummary({
  attemptId,
  value,
}: {
  attemptId?: string | null;
  value: Booking["financialSummary"];
}) {
  const payment = usePaymentQuery(attemptId ?? skipToken, {
    pollingInterval: 15000,
    skipPollingIfUnfocused: true,
    refetchOnMountOrArgChange: true,
  });
  const paymentDetails = payment.currentData;
  const transactions = paymentDetails?.financialSummary.transactions;
  const legacyIssues = transactions
    ? []
    : (value.issues ?? value.reviews ?? []);
  const legacyRefunds = value.refunds ?? [];
  const legacyRefundByReceipt = new Map(
    legacyRefunds.map((refund) => [refund.receiptId, refund]),
  );
  const unlistedRefunds = legacyRefunds.filter(
    (refund) =>
      !transactions?.some(
        (transaction) => transaction.receiptId === refund.receiptId,
      ),
  );
  if (!legacyIssues.length && !transactions?.length && !unlistedRefunds.length)
    return null;
  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">Đối soát và hoàn tiền</h2>
      {payment.isError && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-sm text-muted">
            Chưa cập nhật được trạng thái mới nhất.
          </p>
          <Button size="sm" onClick={() => void payment.refetch()}>
            Tải lại
          </Button>
        </div>
      )}
      {!!legacyIssues.length && (
        <p className="text-sm text-warning">
          Có {legacyIssues.length} mục cần cơ sở hỗ trợ đối soát. Giữ lại chứng
          từ chuyển khoản để được xử lý.
        </p>
      )}
      {paymentDetails &&
        transactions?.map((transaction) => (
          <TransactionDetails
            key={transaction.receiptId}
            transaction={transaction}
            expectedAmount={paymentDetails.amount}
            refund={
              transaction.refund ??
              legacyRefundByReceipt.get(transaction.receiptId)
            }
          />
        ))}
      {unlistedRefunds.map((refund) => (
        <div
          key={refund.receiptId}
          className="flex flex-wrap items-center justify-between gap-3 text-sm"
        >
          <span className="whitespace-nowrap font-medium">
            {money(refund.amount)}
          </span>
          <Badge tone="warning">
            {refundLabels[refund.state] ?? "Đang cập nhật trạng thái hoàn tiền"}
          </Badge>
        </div>
      ))}
    </Card>
  );
}
