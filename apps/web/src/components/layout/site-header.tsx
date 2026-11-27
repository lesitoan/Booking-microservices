"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, ArrowUpRight, UserRound } from "lucide-react";
import { MobileNavigation } from "./mobile-navigation";
import { cn } from "@/lib/cn";
import { SiteBrand } from "./site-brand";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { Button, buttonVariants } from "@/components/ui/button";
import { ApiError } from "@/components/feedback/api-error";
const links = [
  { href: "/", label: "Trang chủ" },
  { href: "/#phong-nghi", label: "Phòng nghỉ" },
  { href: "/#lich-phong", label: "Lịch phòng" },
  { href: "/#huong-dan", label: "Hướng dẫn" },
];
export function SiteHeader() {
  const auth = useAuth();
  const path = usePathname();
  const account =
    auth.user?.role === "ADMIN"
      ? { href: "/admin", label: "Quản trị" }
      : auth.user
        ? { href: "/bookings", label: "Đặt phòng của tôi" }
        : { href: "/login", label: "Đăng nhập / Đăng ký" };
  const profile =
    auth.user?.role === "CUSTOMER"
      ? { href: "/profile", label: "Hồ sơ của tôi" }
      : null;
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border-strong bg-surface">
        <div className="relative mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <SiteBrand />
          <nav
            aria-label="Điều hướng chính"
            className="hidden items-center gap-6 lg:flex"
          >
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={
                  link.href === "/" && path === "/" ? "page" : undefined
                }
                className="inline-flex min-h-11 items-center border-b-2 border-transparent text-sm font-medium text-muted transition-colors hover:text-primary aria-[current=page]:border-primary aria-[current=page]:text-primary"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            {auth.user ? (
              <>
                <Link
                  href={account.href}
                  className={cn(
                    buttonVariants({ variant: "ghost" }),
                    "hidden lg:inline-flex",
                  )}
                >
                  {account.label} <ArrowUpRight aria-hidden size={16} />
                </Link>
                {profile && (
                  <Link
                    href={profile.href}
                    aria-label={profile.label}
                    title={profile.label}
                    aria-current={path === profile.href ? "page" : undefined}
                    className={cn(
                      buttonVariants({ size: "icon" }),
                      "hidden lg:inline-flex",
                    )}
                  >
                    <UserRound aria-hidden size={18} />
                  </Link>
                )}
                <Button
                  aria-label="Đăng xuất"
                  title={"Đăng xuất " + auth.user.displayName}
                  size="icon"
                  loading={auth.signingOut}
                  onClick={() => void auth.signOut().catch(() => undefined)}
                >
                  <LogOut />
                </Button>
              </>
            ) : (
              <Link
                href="/login"
                className={cn(buttonVariants(), "hidden lg:inline-flex")}
              >
                Đăng nhập
              </Link>
            )}
            <MobileNavigation
              links={[...links, account, ...(profile ? [profile] : [])]}
            />
          </div>
        </div>
      </header>
      {auth.logoutError && (
        <div className="mx-auto max-w-7xl p-4">
          <ApiError error={auth.logoutError} />
        </div>
      )}
    </>
  );
}
