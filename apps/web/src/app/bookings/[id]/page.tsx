import { BookingDetailScreen } from "@/screens/bookings/booking-detail-screen";
export const metadata = { title: "Chi tiết đặt phòng" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BookingDetailScreen id={id} />;
}
