import { afterEach, describe, expect, it, vi } from "vitest";
import { rangeDays, shiftDay } from "@/features/admin/lib/admin-dates";
import {
  sessionCleared,
  sessionReceived,
} from "@/features/auth/model/auth-slice";
import { restoreSession } from "@/features/auth/model/restore-session";
import {
  activeWorkflow,
  bookingLabels,
  statusTone,
  stayStatus,
} from "@/features/bookings/lib/status";
import {
  guestOptions,
  parseRoomFilters,
  roomFilterParams,
  stayDateError,
  todayInProperty,
} from "@/features/catalog/lib/stay-search";
import { dateLabel, instantLabel, money } from "@/lib/format";
import { makeStore } from "@/store";

describe("Frontend formatting, booking state, and stay date rules", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("formats VND money without decimals and formats Vietnamese dates", () => {
    expect(money("1500000")).toContain("1.500.000");
    expect(dateLabel("2026-12-24")).toBe("24/12/2026");
    expect(instantLabel("2026-12-24T05:00:00.000Z")).toContain("12:00");
  });

  it("maps booking states, tones, active workflow flags, and front-desk stay status", () => {
    expect(bookingLabels.CONFIRMED).toBe("Đã xác nhận");
    expect(activeWorkflow("PAYMENT_PROCESSING")).toBe(true);
    expect(activeWorkflow("CONFIRMED")).toBe(false);
    expect(statusTone("CONFIRMED")).toBe("success");
    expect(statusTone("MANUAL_REVIEW")).toBe("warning");
    expect(statusTone("FAILED")).toBe("danger");

    expect(stayStatus({ state: "PENDING_HOLD" })).toBeUndefined();
    expect(stayStatus({ state: "CONFIRMED" })?.label).toBe("Chờ nhận phòng");
    expect(
      stayStatus({ state: "CONFIRMED", checkedInAt: "2026-12-10T06:00:00.000Z" })?.label,
    ).toBe("Đang lưu trú");
    expect(
      stayStatus({
        state: "CONFIRMED",
        checkedInAt: "2026-12-10T06:00:00.000Z",
        checkedOutAt: "2026-12-12T02:00:00.000Z",
      })?.label,
    ).toBe("Đã trả phòng");
  });

  it("validates stay dates, URL filter parsing, and admin calendar date helpers", () => {
    const today = todayInProperty();
    const checkIn = shiftDay(today, 3);
    const checkOut = shiftDay(today, 6);
    expect(rangeDays({ fromDate: checkIn, toDate: checkOut })).toBe(3);

    expect(stayDateError({ checkIn: "", checkOut: "" })).toBe(
      "Chọn ngày nhận và ngày trả phòng.",
    );
    expect(stayDateError({ checkIn, checkOut })).toBeUndefined();
    expect(stayDateError({ checkIn: checkOut, checkOut: checkIn })).toBe(
      "Ngày trả phải sau ngày nhận.",
    );
    expect(stayDateError({ checkIn, checkOut: shiftDay(checkIn, 35) })).toBe(
      "Mỗi kỳ lưu trú tối đa 30 đêm.",
    );

    const query = roomFilterParams({ checkIn, checkOut, guestCount: 2 });
    const parsed = parseRoomFilters(query);
    expect(parsed.invalidDates).toBe(false);
    expect(parsed.invalidGuests).toBe(false);
    expect(parsed.filters).toEqual({ checkIn, checkOut, guestCount: 2 });
    expect(guestOptions(3)).toHaveLength(3);
  });

  it("restores auth session via refresh endpoint and clears cache on 401 or logout", async () => {
    const store = makeStore();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({
        data: {
          accessToken: "jwt-token-1",
          expiresIn: 900,
          user: {
            id: "11111111-1111-4111-8111-111111111111",
            email: "khach@example.com",
            displayName: "Khách Hàng",
            role: "CUSTOMER",
          },
        },
      }),
    );

    await store.dispatch(restoreSession());
    expect(store.getState().auth.status).toBe("authenticated");
    expect(store.getState().auth.accessToken).toBe("jwt-token-1");

    store.dispatch(
      sessionReceived({
        accessToken: "jwt-token-2",
        expiresIn: 900,
        user: {
          id: "22222222-2222-4222-8222-222222222222",
          email: "admin@example.com",
          displayName: "Quản Trị",
          role: "ADMIN",
        },
      }),
    );
    expect(store.getState().auth.user?.role).toBe("ADMIN");

    store.dispatch(sessionCleared());
    expect(store.getState().auth.status).toBe("guest");
    expect(store.getState().auth.accessToken).toBeNull();
  });

  it("marks session as guest on 401 refresh and unavailable on 503", async () => {
    const storeGuest = makeStore();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "SESSION_REVOKED" } }), { status: 401 }),
    );
    await storeGuest.dispatch(restoreSession());
    expect(storeGuest.getState().auth.status).toBe("guest");

    const storeDown = makeStore();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Service Unavailable", { status: 503 }),
    );
    await storeDown.dispatch(restoreSession());
    expect(storeDown.getState().auth.status).toBe("unavailable");
  });
});
