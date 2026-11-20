import { Suspense } from "react";
import { HomeScreen } from "@/screens/home/home-screen";
import { Loading } from "@/components/feedback/query-state";
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <HomeScreen />
    </Suspense>
  );
}
