import { AdminRefundDetail } from "@/features/admin/screens/admin-payments";
import { adminRouteId } from "@/features/admin/lib/admin-route-id";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <AdminRefundDetail id={await adminRouteId(params)} />;
}
