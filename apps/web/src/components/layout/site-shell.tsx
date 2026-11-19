"use client";
import Link from "next/link";
import { BedDouble, LogOut } from "lucide-react";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { Button, buttonVariants } from "@/components/ui/button";
import { ApiError } from "@/components/feedback/api-error";
export function SiteShell({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  return (
    <>
      <header className="border-b border-border bg-surface">
        <div className="mx-auto grid max-w-7xl gap-3 px-4 py-4 sm:flex sm:items-center sm:justify-between sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 text-xl font-semibold text-primary"
          >
            <BedDouble aria-hidden size={24} />
            An Nhiên
          </Link>
          <nav
            aria-label="Điều hướng chính"
            className="flex flex-wrap items-center gap-2"
          >
            <Link href="/" className={buttonVariants({ variant: "ghost" })}>
              Khám phá phòng
            </Link>
            {auth.user?.role === "CUSTOMER" && (
              <Link
                href="/bookings"
                className={buttonVariants({ variant: "ghost" })}
              >
                Đặt phòng của tôi
              </Link>
            )}
            {auth.user ? (
              <>
                <span className="hidden text-sm text-muted sm:inline">
                  {auth.user.displayName}
                </span>
                <Button
                  size="icon"
                  aria-label="Đăng xuất"
                  title="Đăng xuất"
                  loading={auth.signingOut}
                  onClick={() => void auth.signOut().catch(() => undefined)}
                >
                  <LogOut aria-hidden />
                </Button>
              </>
            ) : (
              <Link href="/login" className={buttonVariants()}>
                Đăng nhập
              </Link>
            )}
          </nav>
        </div>
      </header>
      {auth.logoutError && (
        <div className="mx-auto max-w-7xl p-4">
          <ApiError error={auth.logoutError} />
        </div>
      )}
      {children}
      <footer className="mx-auto mt-10 max-w-7xl border-t border-border-strong px-4 py-6 text-sm text-muted sm:px-6">
        An Nhiên · Đặt phòng trực tiếp · Giá thanh toán theo báo giá của cơ sở
      </footer>
    </>
  );
}
