import { AdminSagaDetail } from "@/features/admin/screens/admin-bookings";
import { adminRouteId } from "@/features/admin/lib/admin-route-id";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <AdminSagaDetail id={await adminRouteId(params)} />;
}
