import { HOMESTAY } from "@/lib/constants/homestay";
import type { Metadata } from "next";
import { StoreProvider } from "@/store/store-provider";
import "./globals.css";
import { SiteShell } from "@/components/layout/site-shell";
export const metadata: Metadata = {
  icons: { icon: "data:," },
  title: {
    default: HOMESTAY.name + " — Đặt phòng cho chuyến đi",
    template: "%s · " + HOMESTAY.name,
  },
  description: HOMESTAY.description,
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body>
        <StoreProvider>
          <SiteShell>{children}</SiteShell>
        </StoreProvider>
      </body>
    </html>
  );
}
