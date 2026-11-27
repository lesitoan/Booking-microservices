"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  ChartColumn,
  UsersRound,
  BedDouble,
  CalendarDays,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Settings,
} from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/components/feedback/api-error";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { cn } from "@/lib/cn";
import { HOMESTAY } from "@/lib/constants/homestay";
import { useAdminPropertyQuery } from "../api/admin-catalog-api";

const links = [
  { href: "/admin", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/admin/rooms", label: "Phòng & giá", icon: BedDouble },
  { href: "/admin/calendar", label: "Lịch phòng", icon: CalendarDays },
  { href: "/admin/bookings", label: "Đặt phòng", icon: ClipboardList },
  { href: "/admin/payments", label: "Thanh toán", icon: CreditCard },
  { href: "/admin/users", label: "Khách hàng", icon: UsersRound },
  { href: "/admin/statistics", label: "Thống kê doanh thu", icon: ChartColumn },
  { href: "/admin/property", label: "Cài đặt cơ sở", icon: Settings },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const auth = useAuth();
  const { data: property } = useAdminPropertyQuery();
  return (
    <div className="min-h-dvh bg-[#f1f5fb] text-[#142340] lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="border-b border-[#dfe7f3] bg-surface lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 lg:p-5 lg:pt-6">
          <Link href="/admin" className="flex min-w-0 items-center gap-3">
            <Image
              src={HOMESTAY.logo}
              alt=""
              width={48}
              height={48}
              className="size-12 shrink-0 object-contain"
            />
            <span className="min-w-0 truncate text-sm leading-snug font-bold">
              {property?.name || HOMESTAY.name}
            </span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Đăng xuất"
            className="lg:hidden"
            loading={auth.signingOut}
            onClick={() => void auth.signOut().catch(() => undefined)}
          >
            <LogOut aria-hidden />
          </Button>
        </div>
        <nav
          aria-label="Điều hướng quản trị"
          className="flex gap-1 overflow-x-auto px-3 py-3 lg:flex-col lg:px-3 lg:py-5"
        >
          {links.map(({ href, label, icon: Icon }) => {
            const active =
              path === href ||
              (href !== "/admin" && path.startsWith(href + "/"));
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-sm whitespace-nowrap transition-colors",
                  active
                    ? "bg-primary-light font-semibold text-primary"
                    : "text-[#41516a] hover:bg-background hover:text-primary",
                )}
              >
                <Icon size={18} aria-hidden /> {label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto hidden space-y-3 border-t border-border-strong p-4 lg:block">
          <Link
            href="/"
            className="flex min-h-9 items-center gap-2 px-2 text-sm text-muted hover:text-primary"
          >
            <ArrowUpRight size={16} aria-hidden /> Trang đặt phòng
          </Link>
          <div className="flex items-center gap-2">
            <span
              className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-light text-xs font-semibold text-primary"
              aria-hidden
            >
              QT
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {auth.user?.displayName}
              </p>
              <p className="text-xs text-muted">Quản trị viên</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Đăng xuất"
              loading={auth.signingOut}
              onClick={() => void auth.signOut().catch(() => undefined)}
            >
              <LogOut aria-hidden />
            </Button>
          </div>
        </div>
      </aside>
      <main className="mx-auto w-full min-w-0 max-w-[104rem] px-4 py-5 sm:px-6 sm:py-7 xl:px-9 xl:py-9">
        {auth.logoutError ? (
          <div className="mb-4">
            <ApiError error={auth.logoutError} />
          </div>
        ) : null}
        {property && !property.acceptingBookings ? (
          <Badge tone="warning" className="mb-4">
            Đang tạm dừng nhận đặt phòng mới
          </Badge>
        ) : null}
        {children}
      </main>
    </div>
  );
}
