import { Suspense } from "react";
import { BookingsScreen } from "@/screens/bookings/bookings-screen";
import { Loading } from "@/components/feedback/query-state";
export const metadata = { title: "Đặt phòng của tôi" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <BookingsScreen />
    </Suspense>
  );
}
