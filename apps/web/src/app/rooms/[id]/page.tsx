import { Suspense } from "react";
import { RoomScreen } from "@/screens/room/room-screen";
import { Loading } from "@/components/feedback/query-state";
export const metadata = { title: "Chi tiết phòng" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<Loading />}>
      <RoomScreen id={id} />
    </Suspense>
  );
}
