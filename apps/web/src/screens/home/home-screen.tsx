"use client";
import Link from "next/link";
import { MapPin, ArrowUpRight } from "lucide-react";
import { usePropertyQuery } from "@/features/catalog/api/catalog-api";
import { HOMESTAY } from "@/lib/constants/homestay";
import { HomeHero } from "./components/home-hero";
import { HomeRooms } from "./components/home-rooms";
import { HomeAvailability } from "./components/home-availability";
import { HomeGallery } from "./components/home-gallery";
import { HomeComforts, HomeGuide } from "./components/home-guide";
export function HomeScreen() {
  const property = usePropertyQuery();
  return (
    <main className="bg-surface">
      <HomeHero />
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <section
          aria-label="Thông tin homestay"
          className="flex flex-wrap items-center justify-between gap-4 border-b border-border-strong py-6"
        >
          <div className="flex items-start gap-3">
            <MapPin
              size={22}
              className="mt-1 shrink-0 text-primary"
              aria-hidden
            />
            <div>
              <p className="font-semibold">{HOMESTAY.name}</p>
              <p className="mt-1 text-sm text-muted">
                {property.data?.city || "Chốn nghỉ giữa hành trình"} · Lưu trú
                dành cho du khách
              </p>
            </div>
          </div>
          <Link
            href="/#khong-gian"
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary"
          >
            Khám phá homestay <ArrowUpRight size={17} aria-hidden />
          </Link>
        </section>
        <HomeRooms />
        <HomeAvailability />
        <HomeComforts />
        <HomeGallery />
        <HomeGuide />
      </div>
    </main>
  );
}
