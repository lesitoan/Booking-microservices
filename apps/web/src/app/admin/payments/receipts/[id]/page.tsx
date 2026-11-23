import { AdminReceiptDetail } from "@/features/admin/screens/admin-payments";
import { adminRouteId } from "@/features/admin/lib/admin-route-id";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <AdminReceiptDetail id={await adminRouteId(params)} />;
}
