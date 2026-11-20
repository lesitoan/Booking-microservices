"use client";
import Link from "next/link";
import { MapPin, CalendarDays, ArrowUpRight } from "lucide-react";
import { SiteBrand } from "./site-brand";
import { HOMESTAY } from "@/lib/constants/homestay";
import { usePropertyQuery } from "@/features/catalog/api/catalog-api";
export function SiteFooter() {
  const property = usePropertyQuery();
  return (
    <footer className="bg-footer text-footer-muted">
      <div className="mx-auto max-w-7xl px-4 pt-12 pb-6 sm:px-6">
        <div className="grid gap-9 pb-10 md:grid-cols-[1.5fr_1fr_1fr]">
          <div className="space-y-5">
            <SiteBrand inverse />
            <p className="max-w-sm text-sm leading-7">
              {HOMESTAY.description} Chọn căn phòng phù hợp và dành thêm thời
              gian khám phá những điều bạn yêu thích.
            </p>
          </div>
          <div>
            <h2 className="mb-4 text-sm font-semibold text-white">
              Khám phá Làng Lá
            </h2>
            <nav aria-label="Liên kết cuối trang" className="flex flex-col">
              <Link
                className="inline-flex min-h-10 items-center hover:text-white"
                href="/"
              >
                Trang chủ
              </Link>
              <Link
                className="inline-flex min-h-10 items-center hover:text-white"
                href="/#phong-nghi"
              >
                Phòng nghỉ
              </Link>
              <Link
                className="inline-flex min-h-10 items-center hover:text-white"
                href="/#khong-gian"
              >
                Không gian homestay
              </Link>
              <Link
                className="inline-flex min-h-10 items-center hover:text-white"
                href="/#huong-dan"
              >
                Hướng dẫn đặt phòng
              </Link>
            </nav>
          </div>
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-white">
              Chuẩn bị cho chuyến đi
            </h2>
            <p className="flex items-start gap-2 text-sm">
              <MapPin size={17} className="mt-0.5 shrink-0" aria-hidden />
              {property.data?.city || "Việt Nam"}
            </p>
            <p className="flex items-start gap-2 text-sm">
              <CalendarDays size={17} className="mt-0.5 shrink-0" aria-hidden />
              Lưu trú theo đêm · Chọn ngày nhận và trả phòng
            </p>
            <Link
              href="/bookings"
              className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-white"
            >
              Đặt phòng của tôi <ArrowUpRight size={16} aria-hidden />
            </Link>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-6 text-xs">
          <span>
            © {new Date().getFullYear()} {HOMESTAY.name}
          </span>
          <span>Đặt phòng trực tiếp · Giá theo từng kỳ lưu trú</span>
        </div>
      </div>
    </footer>
  );
}
