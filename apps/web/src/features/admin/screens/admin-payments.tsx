"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Pagination } from "@/components/ui/pagination";
import { instantLabel, money } from "@/lib/format";
import {
  useAdminReceiptQuery,
  useAdminRefundQuery,
  useAdminRefundsQuery,
  useAdminReviewsQuery,
  useReconcileAdminPaymentsMutation,
  useRefundAdminReceiptMutation,
  useRetryAdminRefundMutation,
} from "../api/admin-operations-api";
import {
  AdminData,
  AdminHeading,
  AdminStatus,
  AdminTable,
  Field,
  reasonLabel,
  shortId,
  statusLabel,
} from "../components/admin-ui";
import { ReasonAction } from "../components/reason-action";

function ReconcileAction({ receiptId }: { receiptId?: string }) {
  const [reconcile] = useReconcileAdminPaymentsMutation();
  return (
    <ReasonAction
      scope={"admin:reconcile:" + (receiptId ?? "global")}
      label={receiptId ? "Đối soát giao dịch" : "Chạy đối soát"}
      description={
        receiptId
          ? "Payment sẽ tra cứu lại giao dịch này qua API nhà cung cấp."
          : "Payment sẽ lên lịch kiểm tra giao dịch của tài khoản đã cấu hình."
      }
      success="Đã gửi yêu cầu đối soát. Kết quả sẽ được cập nhật sau khi worker xử lý."
      onSubmit={(reason, key) => reconcile({ reason, key, receiptId }).unwrap()}
    />
  );
}

function PaymentFilters({
  states,
  state,
  onChange,
  busy,
  reload,
}: {
  states: string[];
  state: string;
  onChange: (state: string) => void;
  busy: boolean;
  reload: () => unknown;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <Field label="Trạng thái">
        <Select
          label="Trạng thái"
          value={state || "all"}
          onValueChange={(value) => onChange(value === "all" ? "" : value)}
          options={[
            { value: "all", label: "Tất cả" },
            ...states.map((value) => ({ value, label: statusLabel(value) })),
          ]}
        />
      </Field>
      <Button className="ml-auto" loading={busy} onClick={() => void reload()}>
        <RefreshCw aria-hidden />
        Tải lại
      </Button>
    </div>
  );
}

function ReviewList() {
  const [state, setState] = useState("OPEN");
  const [page, setPage] = useState(1);
  const query = useAdminReviewsQuery(
    { page, pageSize: 12, state: state || undefined },
    {
      pollingInterval: 15000,
      skipPollingIfUnfocused: true,
    },
  );
  return (
    <>
      <PaymentFilters
        states={["OPEN"]}
        state={state}
        onChange={(value) => {
          setState(value);
          setPage(1);
        }}
        busy={query.isFetching}
        reload={query.refetch}
      />
      <AdminData
        data={query.currentData}
        error={query.error}
        retry={query.refetch}
      >
        {({ data, meta }) =>
          data.length ? (
            <>
              <AdminTable
                columns={[
                  "Giao dịch",
                  "Số tiền",
                  "Lý do",
                  "Trạng thái",
                  "Thời điểm",
                ]}
              >
                {data.map((item) => (
                  <tr key={item.reviewId}>
                    <td>
                      <Link
                        href={"/admin/payments/receipts/" + item.receiptId}
                        className="font-semibold text-primary hover:underline"
                      >
                        {shortId(item.receiptId)}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap">{money(item.amount)}</td>
                    <td>{reasonLabel(item.reason)}</td>
                    <td>
                      <AdminStatus state={item.state} />
                    </td>
                    <td className="whitespace-nowrap">
                      {instantLabel(item.createdAt)}
                    </td>
                  </tr>
                ))}
              </AdminTable>
              <Pagination
                {...meta}
                onChange={setPage}
                label="Phân trang giao dịch cần kiểm tra"
              />
            </>
          ) : (
            <p className="py-4 text-sm text-muted">
              Chưa có giao dịch cần kiểm tra.
            </p>
          )
        }
      </AdminData>
    </>
  );
}

function RefundList() {
  const [state, setState] = useState("");
  const [page, setPage] = useState(1);
  const query = useAdminRefundsQuery(
    { page, pageSize: 12, state: state || undefined },
    {
      pollingInterval: 15000,
      skipPollingIfUnfocused: true,
    },
  );
  return (
    <>
      <PaymentFilters
        states={[
          "INTENT_STORED",
          "SUBMITTING",
          "PENDING",
          "UNKNOWN",
          "SUCCEEDED",
          "FAILED",
          "REJECTED",
        ]}
        state={state}
        onChange={(value) => {
          setState(value);
          setPage(1);
        }}
        busy={query.isFetching}
        reload={query.refetch}
      />
      <AdminData
        data={query.currentData}
        error={query.error}
        retry={query.refetch}
      >
        {({ data, meta }) =>
          data.length ? (
            <>
              <AdminTable
                columns={["Mã hoàn tiền", "Số tiền", "Trạng thái", "Cập nhật"]}
              >
                {data.map((item) => (
                  <tr key={item.refundId}>
                    <td>
                      <Link
                        href={"/admin/payments/refunds/" + item.refundId}
                        className="font-semibold text-primary hover:underline"
                      >
                        {shortId(item.refundId)}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap">{money(item.amount)}</td>
                    <td>
                      <AdminStatus state={item.state} />
                    </td>
                    <td className="whitespace-nowrap">
                      {instantLabel(item.updatedAt)}
                    </td>
                  </tr>
                ))}
              </AdminTable>
              <Pagination
                {...meta}
                onChange={setPage}
                label="Phân trang hoàn tiền"
              />
            </>
          ) : (
            <p className="py-4 text-sm text-muted">
              Chưa có yêu cầu hoàn tiền phù hợp.
            </p>
          )
        }
      </AdminData>
    </>
  );
}

export function AdminPayments({ view }: { view: "reviews" | "refunds" }) {
  return (
    <>
      <AdminHeading title="Thanh toán" action={<ReconcileAction />} />
      <Card className="border-[#dfe7f3] p-0 sm:p-0">
        <nav
          aria-label="Mục thanh toán"
          className="grid grid-cols-2 divide-x divide-border-strong border-b border-border-strong"
        >
          <Button
            asChild
            variant={view === "reviews" ? "primary" : "ghost"}
            className="h-12 w-full md:h-12"
          >
            <Link
              href="/admin/payments"
              aria-current={view === "reviews" ? "page" : undefined}
            >
              Cần kiểm tra
            </Link>
          </Button>
          <Button
            asChild
            variant={view === "refunds" ? "primary" : "ghost"}
            className="h-12 w-full md:h-12"
          >
            <Link
              href="/admin/payments/refunds"
              aria-current={view === "refunds" ? "page" : undefined}
            >
              Hoàn tiền
            </Link>
          </Button>
        </nav>
        <div className="space-y-4 p-4 sm:p-5">
          {view === "reviews" ? <ReviewList /> : <RefundList />}
        </div>
      </Card>
    </>
  );
}

export function AdminReceiptDetail({ id }: { id: string }) {
  const query = useAdminReceiptQuery(id);
  const [refund] = useRefundAdminReceiptMutation();
  return (
    <>
      <Link
        href="/admin/payments"
        className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft size={16} aria-hidden /> Thanh toán
      </Link>
      <AdminHeading
        title={"Giao dịch " + shortId(id)}
        action={
          <Button
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            Tải lại
          </Button>
        }
      />
      <AdminData
        data={query.currentData}
        error={query.error}
        retry={query.refetch}
      >
        {(receipt) => {
          const refundable =
            receipt.direction === "in" &&
            receipt.mappingState === "MAPPED" &&
            ["EXTRA_PAYMENT", "AMOUNT_MISMATCH", "UNMATCHED"].includes(
              receipt.disposition,
            ) &&
            !receipt.refund;
          return (
            <div className="grid gap-4 xl:grid-cols-2">
              <Card className="space-y-4 border-[#dfe7f3]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold">
                    {money(receipt.amount)}
                  </h2>
                  <AdminStatus state={receipt.mappingState} />
                </div>
                <dl className="grid gap-3 text-sm">
                  <div>
                    <dt className="text-muted">Mã giao dịch</dt>
                    <dd className="font-mono text-xs break-all">
                      {receipt.receiptId}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Phân loại</dt>
                    <dd>
                      {receipt.disposition === "ALLOCATED"
                        ? statusLabel(receipt.disposition)
                        : reasonLabel(receipt.disposition)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Tài khoản</dt>
                    <dd>
                      {receipt.bank} · •••• {receipt.accountLast4}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">Ghi nhận vào</dt>
                    <dd>{instantLabel(receipt.observedAt)}</dd>
                  </div>
                </dl>
                <div className="space-y-1 border-t border-border-strong pt-3 text-sm">
                  <h3 className="font-semibold">Nguồn giao dịch</h3>
                  {receipt.aliases.length ? (
                    receipt.aliases.map((alias) => (
                      <p
                        className="break-all text-muted"
                        key={alias.namespace + ":" + alias.providerId}
                      >
                        {alias.namespace} · {alias.providerId}
                      </p>
                    ))
                  ) : (
                    <p className="text-muted">Chưa có nguồn liên kết.</p>
                  )}
                </div>
              </Card>
              <Card className="space-y-4 border-[#dfe7f3]">
                <h2 className="text-lg font-semibold">Xử lý giao dịch</h2>
                <div className="space-y-3 text-right">
                  <ReconcileAction receiptId={receipt.receiptId} />
                  {receipt.refund ? (
                    <Link
                      href={
                        "/admin/payments/refunds/" + receipt.refund.refundId
                      }
                      className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
                    >
                      Xem yêu cầu hoàn tiền{" "}
                      <AdminStatus state={receipt.refund.state} />
                    </Link>
                  ) : refundable ? (
                    <ReasonAction
                      scope={"admin:refund:" + receipt.receiptId}
                      label="Yêu cầu hoàn tiền"
                      description={
                        "Gửi yêu cầu hoàn toàn bộ " +
                        money(receipt.amount) +
                        " cho giao dịch này."
                      }
                      success="Đã tiếp nhận yêu cầu hoàn tiền."
                      danger
                      onSubmit={(reason, key) =>
                        refund({ id, reason, key }).unwrap()
                      }
                    />
                  ) : (
                    <p className="text-left text-sm text-muted">
                      Giao dịch này chưa đủ điều kiện hoàn trực tiếp trên trang
                      quản trị.
                    </p>
                  )}
                </div>
              </Card>
            </div>
          );
        }}
      </AdminData>
    </>
  );
}

function RefundLookupField({
  name,
  value,
}: {
  name: "ba_xid" | "refund_id";
  value?: string | null;
}) {
  const [copyStatus, setCopyStatus] = useState<"copied" | "failed">();
  const copy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  };
  return (
    <div className="space-y-1">
      <dt className="text-xs text-muted">{name}</dt>
      <dd className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {value ? (
          <>
            <code className="text-sm break-all select-all">{value}</code>
            <Button
              size="sm"
              className="ml-auto"
              aria-label={"Sao chép " + name}
              onClick={() => void copy()}
            >
              Sao chép
            </Button>
          </>
        ) : (
          <span className="text-sm text-muted">Chưa có dữ liệu</span>
        )}
        {copyStatus && (
          <p role="status" className="basis-full text-xs text-muted">
            {copyStatus === "copied"
              ? "Đã sao chép " + name + "."
              : "Không sao chép được. Bạn có thể chọn và sao chép mã ở trên."}
          </p>
        )}
      </dd>
    </div>
  );
}

export function AdminRefundDetail({ id }: { id: string }) {
  const query = useAdminRefundQuery(id, {
    pollingInterval: 15000,
    skipPollingIfUnfocused: true,
  });
  const [retryRefund] = useRetryAdminRefundMutation();
  return (
    <>
      <Link
        href="/admin/payments/refunds"
        className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft size={16} aria-hidden /> Hoàn tiền
      </Link>
      <AdminHeading
        title={"Hoàn tiền " + shortId(id)}
        action={
          <Button
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            Tải lại
          </Button>
        }
      />
      <AdminData
        data={query.currentData}
        error={query.error}
        retry={query.refetch}
      >
        {(refund) => (
          <Card className="max-w-2xl space-y-4 border-[#dfe7f3]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">{money(refund.amount)}</h2>
              <AdminStatus state={refund.state} />
            </div>
            <p className="font-mono text-xs break-all text-muted">
              {refund.refundId}
            </p>
            <p className="text-sm">
              Cập nhật lúc {instantLabel(refund.updatedAt)}
            </p>
            <div className="space-y-3 border-t border-border pt-4">
              <h3 className="text-sm font-semibold">Tra cứu trên SePay</h3>
              <dl className="space-y-3">
                <RefundLookupField name="ba_xid" value={refund.bankAccountId} />
                <RefundLookupField
                  name="refund_id"
                  value={refund.providerRefundId}
                />
              </dl>
            </div>
            {refund.lastError && (
              <p className="text-sm text-warning">
                Lỗi gần nhất: {reasonLabel(refund.lastError)}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <Link
                href={"/admin/payments/receipts/" + refund.receiptId}
                className="text-sm font-medium text-primary hover:underline"
              >
                Xem giao dịch gốc
              </Link>
              {refund.bookingId && (
                <Link
                  href={"/admin/bookings/by-booking/" + refund.bookingId}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  Xem đơn liên quan
                </Link>
              )}
            </div>
            {["PENDING", "UNKNOWN"].includes(refund.state) && (
              <ReasonAction
                scope={"admin:refund:retry:" + refund.refundId}
                label="Thử lại hoàn tiền"
                description="Payment sẽ kiểm tra lại khoản hoàn hiện tại bằng cùng mã yêu cầu."
                success="Đã lên lịch kiểm tra lại khoản hoàn tiền."
                onSubmit={(reason, key) =>
                  retryRefund({ id, reason, key }).unwrap()
                }
              />
            )}
          </Card>
        )}
      </AdminData>
    </>
  );
}
