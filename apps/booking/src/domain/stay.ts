const businessOffset = '+07:00';
export const checkInTime = '12:00:00';
export const checkOutTime = '10:00:00';

export function scheduledStay(checkIn: string, checkOut: string) {
  return {
    scheduled_check_in_at: new Date(checkIn + 'T' + checkInTime + businessOffset),
    scheduled_check_out_at: new Date(checkOut + 'T' + checkOutTime + businessOffset),
  };
}

const hourMs = 60 * 60 * 1000;

export function customerRefundPercent(scheduledCheckIn: Date, requestedAt: Date): 80 | 100 | null {
  const remaining = scheduledCheckIn.getTime() - requestedAt.getTime();
  if (remaining >= 48 * hourMs) return 100;
  if (remaining >= 24 * hourMs) return 80;
  return null;
}

export function cancellationRefundAmount(total: string, percent: 0 | 80 | 100): string {
  return ((BigInt(total) * BigInt(percent) + 50n) / 100n).toString();
}
