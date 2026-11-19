import type { Metadata } from "next";
import { StoreProvider } from "@/store/store-provider";
import "./globals.css";
export const metadata: Metadata = {
  icons: { icon: "data:," },
  title: { default: "An Nhiên — Đặt phòng", template: "%s · An Nhiên" },
  description: "Không gian nghỉ ngơi và đặt phòng trực tiếp tại An Nhiên.",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body>
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
