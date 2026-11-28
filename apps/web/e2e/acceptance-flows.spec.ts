import { expect, test, type Page } from "@playwright/test";

const correlationId = "11111111-2222-4333-8444-555555555555";
const roomId = "22222222-2222-4222-8222-222222222222";
const quoteId = "33333333-3333-4333-8333-333333333333";
const bookingId = "44444444-4444-4444-8444-444444444444";
const reservationId = "55555555-5555-4555-8555-555555555555";
const attemptId = "66666666-6666-4666-8666-666666666666";

function envelope(data: unknown, meta: Record<string, unknown> = {}) {
  return { data, meta: { correlationId, ...meta } };
}

async function installCustomerApiMocks(page: Page) {
  let bookingPhase: "AWAITING_PAYMENT" | "PAYMENT_PROCESSING" | "CONFIRMED" = "AWAITING_PAYMENT";
  const futureHold = new Date(Date.now() + 9 * 60 * 1000).toISOString();
  const futureQuote = new Date(Date.now() + 2 * 60 * 1000).toISOString();

  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();

    if (path === "/api/v1/auth/refresh" && method === "POST") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({
            accessToken: "e2e-customer-token",
            expiresIn: 900,
            user: {
              id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
              email: "customer@example.com",
              displayName: "Khách Nghiệm Thu",
              role: "CUSTOMER",
            },
          }),
        ),
      });
    }

    if (path === "/api/v1/property" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({
            name: "Làng Lá HomeStay",
            city: "Đà Lạt",
            address: "12 Đồi Thông",
            description: "Homestay một cơ sở phục vụ kiểm thử AT-53",
            imageUrls: [],
            timezone: "Asia/Ho_Chi_Minh",
            acceptingBookings: true,
          }),
        ),
      });
    }

    if (path === "/api/v1/rooms" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope(
            {
              rooms: [
                {
                  id: roomId,
                  code: "VALLEY-01",
                  name: "Phòng Thung Lũng Thông",
                  description: "Phòng đôi nhìn ra rừng thông.",
                  capacity: 2,
                  basePrice: "950000",
                  amenities: ["Wi-Fi", "Ban công"],
                  imageUrls: [],
                },
              ],
            },
            { total: 1, page: 1, pageSize: 4 },
          ),
        ),
      });
    }

    if (path === `/api/v1/rooms/${roomId}` && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({
            id: roomId,
            code: "VALLEY-01",
            name: "Phòng Thung Lũng Thông",
            description: "Phòng đôi nhìn ra rừng thông.",
            capacity: 2,
            basePrice: "950000",
            amenities: ["Wi-Fi", "Ban công"],
            imageUrls: [],
          }),
        ),
      });
    }

    if (path === "/api/v1/availability-calendar" && method === "GET") {
      const fromDate = url.searchParams.get("fromDate") ?? "2026-12-10";
      const toDate = url.searchParams.get("toDate") ?? "2026-12-17";
      const days: string[] = [];
      for (
        let ts = Date.parse(fromDate);
        ts < Date.parse(toDate);
        ts += 86_400_000
      ) {
        days.push(new Date(ts).toISOString().slice(0, 10));
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope(
            {
              fromDate,
              toDate,
              timezone: "Asia/Ho_Chi_Minh",
              today: fromDate,
              observedAt: new Date().toISOString(),
              acceptingBookings: true,
              rooms: [
                {
                  roomId,
                  code: "VALLEY-01",
                  name: "Phòng Thung Lũng Thông",
                  capacity: 2,
                  days: days.map((date) => ({ date, status: "AVAILABLE" })),
                },
              ],
            },
            { total: 1, page: 1, pageSize: 20 },
          ),
        ),
      });
    }

    if (path === "/api/v1/quotes" && method === "POST") {
      const body = req.postDataJSON() as {
        checkIn: string;
        checkOut: string;
        guestCount: number;
      };
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({
            quoteId,
            roomId,
            roomCode: "VALLEY-01",
            checkIn: body.checkIn,
            checkOut: body.checkOut,
            guestCount: body.guestCount,
            nights: 2,
            nightlyPrices: [
              { date: body.checkIn, amount: "950000" },
              { date: body.checkOut, amount: "950000" },
            ],
            totalAmount: "1900000",
            currency: "VND",
            expiresAt: futureQuote,
            availabilityGuaranteed: false,
          }),
        ),
      });
    }

    if (path === "/api/v1/bookings" && method === "POST") {
      return route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({
            bookingId,
            state: "PENDING_HOLD",
            statusUrl: `/api/v1/bookings/${bookingId}`,
          }),
        ),
      });
    }

    if (path === `/api/v1/bookings/${bookingId}/pay` && method === "POST") {
      bookingPhase = "PAYMENT_PROCESSING";
      return route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({
            bookingId,
            state: "PAYMENT_PROCESSING",
            attemptId,
            statusUrl: `/api/v1/payments/${attemptId}`,
          }),
        ),
      });
    }

    if (path === `/api/v1/payments/${attemptId}` && method === "GET") {
      setTimeout(() => {
        bookingPhase = "CONFIRMED";
      }, 600);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({
            environment: "sandbox",
            attemptId,
            bookingId,
            state: "AWAITING_TRANSFER",
            amount: "1900000",
            currency: "VND",
            deadline: futureHold,
            instructionsClosed: false,
            updatedAt: new Date().toISOString(),
            instruction: {
              bankName: "VietinBank",
              accountNumber: "1029384756",
              amount: "1900000",
              currency: "VND",
              paymentCode: "BK00000123",
              deadline: futureHold,
              qrUrl: null,
            },
            financialSummary: {
              allocationId: null,
              reviews: [],
              refunds: [],
              transactions: [],
            },
          }),
        ),
      });
    }

    if (path === `/api/v1/bookings/${bookingId}` && method === "GET") {
      const isConfirmed = bookingPhase === "CONFIRMED";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({
            bookingId,
            reservationId,
            snapshot: {
              quoteId,
              roomId,
              roomCode: "VALLEY-01",
              checkIn: "2026-12-20",
              checkOut: "2026-12-22",
              guestCount: 2,
              nights: 2,
              nightlyPrices: [
                { date: "2026-12-20", amount: "950000" },
                { date: "2026-12-21", amount: "950000" },
              ],
              totalAmount: "1900000",
              currency: "VND",
            },
            state: bookingPhase,
            reasonCode: null,
            holdExpiresAt: futureHold,
            attemptId: bookingPhase === "AWAITING_PAYMENT" ? null : attemptId,
            confirmedAt: isConfirmed ? new Date().toISOString() : null,
            scheduledCheckInAt: "2026-12-20T05:00:00.000Z",
            scheduledCheckOutAt: "2026-12-22T03:00:00.000Z",
            checkedInAt: null,
            checkedOutAt: null,
            financialSummary: {
              allocationId: isConfirmed ? "77777777-7777-4777-8777-777777777777" : null,
              issues: [],
              refunds: [],
              updatedAt: new Date().toISOString(),
            },
            allowedActions:
              bookingPhase === "AWAITING_PAYMENT"
                ? ["VIEW", "PAY", "CANCEL"]
                : ["VIEW", "VIEW_PAYMENT"],
            version: isConfirmed ? 3 : 2,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            stay: {
              cancellation: null,
              customerRefund: isConfirmed
                ? { percent: 100, amount: "1900000" }
                : null,
              checkInCode: isConfirmed ? "849201" : null,
              adminActions: [],
            },
          }),
        ),
      });
    }

    if (path === "/api/v1/bookings" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope(
            [
              {
                bookingId,
                reservationId,
                snapshot: {
                  quoteId,
                  roomId,
                  roomCode: "VALLEY-01",
                  checkIn: "2026-12-20",
                  checkOut: "2026-12-22",
                  guestCount: 2,
                  nights: 2,
                  nightlyPrices: [
                    { date: "2026-12-20", amount: "950000" },
                    { date: "2026-12-21", amount: "950000" },
                  ],
                  totalAmount: "1900000",
                  currency: "VND",
                },
                state: "CONFIRMED",
                reasonCode: null,
                holdExpiresAt: futureHold,
                attemptId,
                confirmedAt: new Date().toISOString(),
                scheduledCheckInAt: "2026-12-20T05:00:00.000Z",
                scheduledCheckOutAt: "2026-12-22T03:00:00.000Z",
                checkedInAt: null,
                checkedOutAt: null,
                financialSummary: {
                  allocationId: "77777777-7777-4777-8777-777777777777",
                  issues: [],
                  updatedAt: new Date().toISOString(),
                },
                allowedActions: ["VIEW", "VIEW_PAYMENT"],
                version: 3,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            ],
            { total: 1, page: 1, pageSize: 5 },
          ),
        ),
      });
    }

    return route.fulfill({ status: 404, body: JSON.stringify({ error: { code: "NOT_FOUND" } }) });
  });
}

test("AT-53 Customer UI journey: room list -> booking hold -> payment instructions -> confirmation -> session reload & history", async ({
  page,
}) => {
  await installCustomerApiMocks(page);

  await page.goto("/");
  await expect(page.getByText("Phòng VALLEY-01").first()).toBeVisible();

  // Customer cannot enter Admin area (AT-54 role boundary)
  await page.goto("/admin/property");
  await expect(page.getByText("Tài khoản không có quyền truy cập")).toBeVisible();

  // Navigate to active booking detail -> pay -> transfer instructions -> confirmed
  await page.goto(`/bookings/${bookingId}`);
  await expect(page.getByText("Chờ thanh toán").first()).toBeVisible();

  await page.getByRole("button", { name: /Thanh toán/i }).click();
  await expect(page.getByText("BK00000123")).toBeVisible();
  await expect(page.getByText("VietinBank")).toBeVisible();

  // Wait for polling to reflect server-side CONFIRMED state
  await expect(page.getByText("849201")).toBeVisible({ timeout: 15_000 });

  // Refresh page to verify session restoration preserves server truth
  await page.reload();
  await expect(page.getByText("849201")).toBeVisible();

  await page.goto("/bookings");
  await expect(page.getByText("20/12/2026 — 22/12/2026")).toBeVisible();
  await expect(page.getByText("Đã xác nhận").first()).toBeVisible();
});

test("AT-54 Admin UI journey: single property management and reason-guarded payment reconciliation", async ({
  page,
}) => {
  let reconcileSubmittedReason: string | undefined;

  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();

    if (path === "/api/v1/auth/refresh" && method === "POST") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({
            accessToken: "e2e-admin-token",
            expiresIn: 900,
            user: {
              id: "99999999-9999-4999-8999-999999999999",
              email: "admin@example.com",
              displayName: "Quản Trị Cơ Sở",
              role: "ADMIN",
            },
          }),
        ),
      });
    }

    if (path === "/api/v1/admin/property" && method === "GET") {
      return route.fulfill({
        status: 200,
        headers: { ETag: '"1"', "Content-Type": "application/json" },
        body: JSON.stringify(
          envelope({
            name: "Làng Lá HomeStay",
            city: "Đà Lạt",
            address: "12 Đồi Thông",
            description: "Cơ sở duy nhất",
            imageUrls: [],
            timezone: "Asia/Ho_Chi_Minh",
            acceptingBookings: true,
            version: 1,
          }),
        ),
      });
    }

    if (path === "/api/v1/admin/property" && method === "PATCH") {
      const body = req.postDataJSON() as Record<string, unknown>;
      return route.fulfill({
        status: 200,
        headers: { ETag: '"2"', "Content-Type": "application/json" },
        body: JSON.stringify(
          envelope({
            ...body,
            timezone: "Asia/Ho_Chi_Minh",
            version: 2,
          }),
        ),
      });
    }

    if (path === "/api/v1/admin/payments/reviews" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(envelope([], { total: 0, page: 1, pageSize: 20 })),
      });
    }

    if (path === "/api/v1/admin/payments/refunds" && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(envelope([], { total: 0, page: 1, pageSize: 20 })),
      });
    }

    if (path === "/api/v1/admin/payments/reconcile" && method === "POST") {
      const body = req.postDataJSON() as { reason: string };
      reconcileSubmittedReason = body.reason;
      return route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify(
          envelope({ jobId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", state: "QUEUED" }),
        ),
      });
    }

    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(envelope([])) });
  });

  await page.goto("/admin/property");
  await expect(page.locator('input[name="name"]')).toHaveValue("Làng Lá HomeStay");

  await page.goto("/admin/payments");
  const reconcileTrigger = page.getByRole("button", { name: /Đối soát/i }).first();
  await reconcileTrigger.click();

  const confirmBtn = page.getByRole("button", { name: "Xác nhận" });
  await expect(confirmBtn).toBeDisabled();

  await page.getByRole("textbox").last().fill("Kiểm tra đối soát định kỳ ca trực");
  await expect(confirmBtn).toBeEnabled();
  await confirmBtn.click();

  await expect.poll(() => reconcileSubmittedReason).toBe("Kiểm tra đối soát định kỳ ca trực");
});
