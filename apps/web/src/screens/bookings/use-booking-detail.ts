"use client";
import { useMemo, useReducer } from "react";
import { useAppSelector } from "@/store/hooks";
import {
  bookingsApi,
  useBookingQuery,
  useBookingActionMutation,
} from "@/features/bookings/api/bookings-api";
import { activeWorkflow } from "@/features/bookings/lib/status";
import { useIdempotentAction } from "@/hooks/use-idempotent-action";
import { useCountdown } from "@/hooks/use-countdown";
export function useBookingDetail(id: string) {
  const select = useMemo(() => bookingsApi.endpoints.booking.select(id), [id]);
  const cached = useAppSelector(select);
  const cancellation = cached.data?.stay?.cancellation;
  const booking = useBookingQuery(id, {
    pollingInterval: cached.error
      ? 10000
      : !cached.data ||
          activeWorkflow(cached.data.state) ||
          cancellation?.refundState === "PENDING"
        ? 2000
        : cancellation?.status === "PENDING" || cached.data.stay?.customerRefund
          ? 10000
          : cached.data.state === "CONFIRMED" && !cached.data.checkedOutAt
            ? 15000
            : 0,
    skipPollingIfUnfocused: true,
    refetchOnFocus: true,
    refetchOnMountOrArgChange: true,
  });
  const [act, action] = useBookingActionMutation();
  const once = useIdempotentAction("booking:" + id);
  const [confirmCancel, setConfirmCancel] = useReducer(
    (_: boolean, next: boolean) => next,
    false,
  );
  const countdown = useCountdown(booking.data?.holdExpiresAt);
  const perform = async (kind: "pay" | "cancel") => {
    try {
      await once({ id, kind }, (key) =>
        act({ id, action: kind, key }).unwrap(),
      );
      setConfirmCancel(false);
    } catch {}
  };
  return {
    booking,
    action,
    perform,
    countdown,
    confirmCancel,
    setConfirmCancel,
  };
}
