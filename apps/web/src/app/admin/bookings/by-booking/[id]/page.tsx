import { AdminBookingDetail } from "@/features/admin/screens/admin-bookings";
import { adminRouteId } from "@/features/admin/lib/admin-route-id";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <AdminBookingDetail id={await adminRouteId(params)} />;
}
