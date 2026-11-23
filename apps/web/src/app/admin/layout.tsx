import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminShell } from "@/features/admin/components/admin-shell";
import { SessionGate } from "@/features/auth/components/session-gate";

export const metadata: Metadata = {
  title: "Quản trị",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div data-admin-ui="">
      <SessionGate role="ADMIN">
        <AdminShell>{children}</AdminShell>
      </SessionGate>
    </div>
  );
}
