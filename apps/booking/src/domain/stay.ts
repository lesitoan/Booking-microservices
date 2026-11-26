const businessOffset = '+07:00';
export const checkInTime = '12:00:00';
export const checkOutTime = '10:00:00';

export function scheduledStay(checkIn: string, checkOut: string) {
  return {
    scheduled_check_in_at: new Date(checkIn + 'T' + checkInTime + businessOffset),
    scheduled_check_out_at: new Date(checkOut + 'T' + checkOutTime + businessOffset),
  };
}
