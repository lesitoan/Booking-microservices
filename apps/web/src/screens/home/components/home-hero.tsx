"use client";
import Image from "next/image";
import Link from "next/link";
import {
  CalendarDays,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Wifi,
  MapPin,
  Leaf,
} from "lucide-react";
import { HOMESTAY } from "@/lib/constants/homestay";
import { Button, buttonVariants } from "@/components/ui/button";
import { useHeroCarousel } from "../hooks/use-hero-carousel";
export function HomeHero() {
  const model = useHeroCarousel();
  return (
    <section
      aria-label="Khám phá Làng Lá HomeStay"
      className="relative isolate overflow-hidden text-white"
    >
      <Image
        src={model.image.src}
        alt={model.image.alt}
        fill
        priority
        sizes="100vw"
        className="-z-20 object-cover"
        unoptimized
      />
      <div className="absolute inset-0 -z-10 bg-black/60 lg:bg-linear-to-r lg:from-black/75 lg:via-black/60 lg:to-black/35" />
      <div className="mx-auto flex min-h-[640px] max-w-7xl flex-col justify-between px-4 pt-20 pb-5 sm:min-h-[600px] sm:px-6 sm:pt-24 lg:min-h-[640px]">
        <div className="max-w-xl space-y-5">
          <p className="flex items-center gap-2 text-sm font-medium">
            <span className="size-2 rounded-full bg-white" />
            Homestay cho những chuyến đi
          </p>
          <h1 className="font-serif text-[40px] leading-tight font-medium italic sm:text-6xl">
            {HOMESTAY.name}
          </h1>
          <p className="text-balance text-2xl leading-snug font-semibold sm:text-3xl">
            Dừng chân giữa hành trình.
            <br />Ở lại cùng những điều bình dị.
          </p>
          <p className="max-w-md text-pretty text-sm leading-7 text-white">
            Một chốn nghỉ ngơi ấm áp cho chuyến đi của bạn, gia đình và những
            người bạn đồng hành.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/#phong-nghi"
              className={buttonVariants({ variant: "primary" })}
            >
              <CalendarDays aria-hidden />
              Chọn ngày, đặt phòng
            </Link>
            <Link
              href="/#khong-gian"
              className={buttonVariants({ variant: "image" })}
            >
              Khám phá không gian <ArrowRight aria-hidden />
            </Link>
          </div>
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/40 pt-4">
          <div className="flex flex-wrap gap-x-6 gap-y-3 text-xs sm:text-sm">
            <span className="flex items-center gap-2">
              <Wifi size={16} aria-hidden />
              Wi-Fi
            </span>
            <span className="flex items-center gap-2">
              <Leaf size={16} aria-hidden />
              Không gian nghỉ ngơi
            </span>
            <span className="flex items-center gap-2">
              <MapPin size={16} aria-hidden />
              Đặt phòng trực tiếp
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="mr-2 rounded-md bg-black/60 px-2 py-1 text-xs tabular-nums">
              {String(model.index + 1).padStart(2, "0")} /{" "}
              {HOMESTAY.images.length}
            </span>
            <Button
              variant="image"
              size="icon"
              aria-label="Ảnh trước"
              onClick={model.previous}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="image"
              size="icon"
              aria-label="Ảnh tiếp theo"
              onClick={model.next}
            >
              <ChevronRight />
            </Button>
            <Button
              variant="image"
              size="icon"
              aria-label={
                model.playing ? "Dừng trình chiếu" : "Phát trình chiếu"
              }
              aria-pressed={model.playing}
              onClick={model.toggle}
            >
              {model.playing ? <Pause /> : <Play />}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
