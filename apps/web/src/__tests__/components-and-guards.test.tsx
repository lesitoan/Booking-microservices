import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SessionGate } from "@/features/auth/components/session-gate";
import { ReasonAction } from "@/features/admin/components/reason-action";
import { BookingCancellation } from "@/features/bookings/components/booking-cancellation";
import { PaymentPanel } from "@/features/payments/components/payment-panel";
import type { BookingDetail } from "@/features/bookings/api/bookings-api";
import { renderWithStore } from "@/test/render-with-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/property",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const customerSession = {
  accessToken: "customer-jwt",
  expiresIn: 900,
  user: {
    id: "11111111-1111-4111-8111-111111111111",
    email: "customer@example.com",
    displayName: "Nguyễn Văn Khách",
    role: "CUSTOMER" as const,
  },
};

const adminSession = {
  accessToken: "admin-jwt",
  expiresIn: 900,
  user: {
    id: "99999999-9999-4999-8999-999999999999",
    email: "admin@example.com",
    displayName: "Quản Trị Viên",
    role: "ADMIN" as const,
  },
};

describe("AT-53, AT-54, AT-56 UI Component & Security Guards", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("SessionGate blocks CUSTOMER from ADMIN screens and prompts guests to sign in (AT-54)", () => {
    const guestRender = renderWithStore(
      <SessionGate role="ADMIN">
        <div>Nội dung quản trị mật</div>
      </SessionGate>,
      { auth: { kind: "guest" } },
    );
    expect(screen.getByText("Đăng nhập để tiếp tục")).toBeInTheDocument();
    expect(screen.queryByText("Nội dung quản trị mật")).not.toBeInTheDocument();
    guestRender.unmount();

    const customerRender = renderWithStore(
      <SessionGate role="ADMIN">
        <div>Nội dung quản trị mật</div>
      </SessionGate>,
      { auth: { kind: "authenticated", session: customerSession } },
    );
    expect(screen.getByText("Tài khoản không có quyền truy cập")).toBeInTheDocument();
    expect(screen.queryByText("Nội dung quản trị mật")).not.toBeInTheDocument();
    customerRender.unmount();

    renderWithStore(
      <SessionGate role="ADMIN">
        <div>Nội dung quản trị mật</div>
      </SessionGate>,
      { auth: { kind: "authenticated", session: adminSession } },
    );
    expect(screen.getByText("Nội dung quản trị mật")).toBeInTheDocument();
  });

  it("ReasonAction enforces non-empty reason and supplies an Idempotency-Key for Admin operations (AT-54)", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue({ ok: true });

    renderWithStore(
      <ReasonAction
        scope="recover-saga:test-1"
        label="Phục hồi tiến trình"
        description="Gửi lại lệnh bị gián đoạn."
        success="Đã gửi yêu cầu phục hồi."
        onSubmit={onSubmit}
      />,
      { auth: { kind: "authenticated", session: adminSession } },
    );

    await user.click(screen.getByRole("button", { name: "Phục hồi tiến trình" }));
    const confirmBtn = screen.getByRole("button", { name: "Xác nhận" });
    expect(confirmBtn).toBeDisabled();

    await user.type(screen.getByRole("textbox"), "   ");
    expect(confirmBtn).toBeDisabled();

    await user.clear(screen.getByRole("textbox"));
    await user.type(screen.getByRole("textbox"), "Đối soát lại sau sự cố mạng");
    expect(confirmBtn).toBeEnabled();

    await user.click(confirmBtn);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const [submittedReason, idempotencyKey] = onSubmit.mock.calls[0];
    expect(submittedReason).toBe("Đối soát lại sau sự cố mạng");
    expect(idempotencyKey).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(await screen.findByText("Đã gửi yêu cầu phục hồi.")).toBeInTheDocument();
  });

  it("BookingCancellation renders refund preview and escapes untrusted HTML in cancellation reason (AT-53, AT-56)", () => {
    const maliciousMemo = '<img src=x onerror="window.__xss=1"><script>alert(1)</script>';
    const booking: BookingDetail = {
      bookingId: "33333333-3333-4333-8333-333333333333",
      reservationId: "44444444-4444-4444-8444-444444444444",
      state: "CONFIRMED",
      reasonCode: null,
      holdExpiresAt: null,
      attemptId: "55555555-5555-4555-8555-555555555555",
      confirmedAt: "2026-12-01T10:00:00.000Z",
      scheduledCheckInAt: "2026-12-20T05:00:00.000Z",
      scheduledCheckOutAt: "2026-12-22T03:00:00.000Z",
      checkedInAt: null,
      checkedOutAt: null,
      allowedActions: ["VIEW", "VIEW_PAYMENT"],
      version: 2,
      createdAt: "2026-12-01T09:55:00.000Z",
      updatedAt: "2026-12-01T10:00:00.000Z",
      snapshot: {
        quoteId: "66666666-6666-4666-8666-666666666666",
        roomId: "77777777-7777-4777-8777-777777777777",
        roomCode: "GARDEN-01",
        checkIn: "2026-12-20",
        checkOut: "2026-12-22",
        guestCount: 2,
        nights: 2,
        nightlyPrices: [
          { date: "2026-12-20", amount: "600000" },
          { date: "2026-12-21", amount: "600000" },
        ],
        totalAmount: "1200000",
        currency: "VND",
      },
      financialSummary: {
        allocationId: "88888888-8888-4888-8888-888888888888",
        issues: [],
        refunds: [],
        updatedAt: "2026-12-01T10:00:00.000Z",
      },
      stay: {
        cancellation: {
          cancellationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          source: "CUSTOMER",
          status: "PENDING",
          reason: maliciousMemo,
          requestedAt: "2026-12-02T08:00:00.000Z",
          refundPercent: 80,
          refundAmount: "960000",
          refundState: null,
          refundId: null,
          decidedAt: null,
          decisionReason: null,
        },
        customerRefund: {
          percent: 80,
          amount: "960000",
        },
        checkInCode: null,
        adminActions: [],
      },
    };

    const { container } = renderWithStore(<BookingCancellation booking={booking} />, {
      auth: { kind: "authenticated", session: customerSession },
    });

    expect(screen.getAllByText(/960\.000/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/80%/).length).toBeGreaterThanOrEqual(1);
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img[onerror]")).toBeNull();
    expect(
      screen.getByText((content) => content.includes(maliciousMemo)),
    ).toBeInTheDocument();
  });

  it("PaymentPanel displays bank transfer instructions and sends Idempotency-Key when checking payment (AT-53)", async () => {
    const user = userEvent.setup();
    const attemptId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const futureDeadline = new Date(Date.now() + 8 * 60 * 1000).toISOString();
    const capturedHeaders: Record<string, string | null>[] = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const method = init?.method ?? (input instanceof Request ? input.method : "GET");
      if (url.includes(`/api/v1/payments/${attemptId}/check`) && method === "POST") {
        const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
        capturedHeaders.push({
          idempotencyKey: headers.get("idempotency-key"),
          authorization: headers.get("authorization"),
        });
        return Response.json(
          {
            data: { jobId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", state: "QUEUED" },
            meta: { correlationId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" },
          },
          { status: 202 },
        );
      }
      return Response.json({
        data: {
          environment: "sandbox",
          attemptId,
          bookingId: "33333333-3333-4333-8333-333333333333",
          state: "AWAITING_TRANSFER",
          amount: "1200000",
          currency: "VND",
          deadline: futureDeadline,
          instructionsClosed: false,
          updatedAt: new Date().toISOString(),
          instruction: {
            bankName: "VietinBank",
            accountNumber: "1029384756",
            amount: "1200000",
            currency: "VND",
            paymentCode: "BK00000999",
            deadline: futureDeadline,
            qrUrl: null,
          },
          financialSummary: {
            allocationId: null,
            reviews: [],
            refunds: [],
            transactions: [],
          },
        },
        meta: { correlationId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee" },
      });
    });

    renderWithStore(<PaymentPanel id={attemptId} />, {
      auth: { kind: "authenticated", session: customerSession },
    });

    expect(
      await screen.findByText("VietinBank", {}, { timeout: 3500 }),
    ).toBeInTheDocument();
    expect(screen.getByText("1029384756")).toBeInTheDocument();
    expect(screen.getByText("BK00000999")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Kiểm tra thanh toán/i }));
    await waitFor(() => expect(capturedHeaders.length).toBe(1));
    expect(capturedHeaders[0].idempotencyKey).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(capturedHeaders[0].authorization).toBe("Bearer customer-jwt");
  });
});
