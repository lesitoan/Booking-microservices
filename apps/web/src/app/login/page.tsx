import { Suspense } from "react";
import { AuthScreen } from "@/screens/auth/auth-screen";
import { Loading } from "@/components/feedback/query-state";
export const metadata = { title: "Đăng nhập" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <AuthScreen mode="login" />
    </Suspense>
  );
}
