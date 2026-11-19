"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "../hooks/use-auth";
import { Card } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Loading } from "@/components/feedback/query-state";
export function SessionGate({
  children,
  role,
}: {
  children: React.ReactNode;
  role?: "CUSTOMER" | "ADMIN";
}) {
  const auth = useAuth();
  const pathname = usePathname();
  if (auth.status === "idle" || auth.status === "restoring")
    return <Loading label="Đang khôi phục phiên..." />;
  if (auth.status === "unavailable")
    return (
      <Card className="mx-auto my-10 max-w-xl space-y-4">
        <h1 className="font-semibold">Chưa khôi phục được phiên</h1>
        <p className="text-sm text-muted">
          Kiểm tra kết nối rồi thử lại để tiếp tục.
        </p>
        <Button onClick={() => void auth.restore()}>Kết nối lại</Button>
      </Card>
    );
  if (!auth.user)
    return (
      <Card className="mx-auto my-10 max-w-xl space-y-4">
        <h1 className="text-xl font-semibold">Đăng nhập để tiếp tục</h1>
        <Link
          className={buttonVariants({ variant: "primary" })}
          href={"/login?returnTo=" + encodeURIComponent(pathname)}
        >
          Đăng nhập
        </Link>
      </Card>
    );
  if (role && auth.user.role !== role)
    return (
      <Card className="mx-auto my-10 max-w-xl space-y-3">
        <h1 className="font-semibold">Tài khoản không có quyền truy cập</h1>
        <p className="text-sm text-muted">
          Khu vực này dành cho{" "}
          {role === "CUSTOMER" ? "khách đặt phòng" : "quản trị viên"}.
        </p>
        <Link href="/" className={buttonVariants()}>
          Về trang phòng
        </Link>
      </Card>
    );
  return children;
}
