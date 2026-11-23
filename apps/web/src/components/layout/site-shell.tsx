"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
export function SiteShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  if (path === "/admin" || path.startsWith("/admin/")) return children;
  return (
    <>
      <SiteHeader />
      {children}
      <SiteFooter />
    </>
  );
}
