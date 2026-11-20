"use client";
import Image from "next/image";
import { Images, Maximize2, ChevronLeft, ChevronRight } from "lucide-react";
import { HOMESTAY } from "@/lib/constants/homestay";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { SectionHeading } from "./section-heading";
import { useHomeGallery } from "../hooks/use-home-gallery";
export function HomeGallery() {
  const model = useHomeGallery();
  return (
    <section
      id="khong-gian"
      className="space-y-6 border-t border-border-strong py-12 sm:py-16"
    >
      <SectionHeading
        eyebrow="Một góc nhìn gần hơn"
        title="Không gian tại Làng Lá"
        description="Tìm một góc nghỉ ngơi cho hành trình của riêng bạn."
        action={
          <Button variant="ghost" onClick={() => model.open(0)}>
            <Images />
            Xem {HOMESTAY.images.length} ảnh
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {HOMESTAY.images.slice(0, 5).map((image, index) => (
          <button
            key={image.src}
            type="button"
            aria-label={"Xem ảnh " + (index + 1) + ": " + image.alt}
            onClick={() => model.open(index)}
            className={
              "group relative isolate overflow-hidden rounded-xl text-left " +
              (index === 0
                ? "col-span-2 aspect-[4/3] md:row-span-2 md:aspect-auto"
                : "aspect-[4/3]")
            }
          >
            <Image
              src={image.src}
              alt={image.alt}
              fill
              sizes={
                index === 0
                  ? "(max-width:768px) 100vw, 50vw"
                  : "(max-width:768px) 50vw, 25vw"
              }
              className="-z-10 object-cover"
              unoptimized
            />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-black/65 p-3 text-white">
              <span className="text-sm font-medium text-balance">
                {index === 0 ? "Chốn nghỉ giữa hành trình" : "Một góc Làng Lá"}
              </span>
              <Maximize2 size={16} aria-hidden />
            </div>
          </button>
        ))}
      </div>
      <Dialog
        open={model.index !== null}
        onOpenChange={(open) => {
          if (!open) model.close();
        }}
        title="Không gian Làng Lá HomeStay"
        description="Khám phá bộ ảnh của homestay. Dùng phím mũi tên để chuyển ảnh."
        size="wide"
      >
        {model.image && (
          <div className="space-y-4">
            <div className="relative h-[55dvh] overflow-hidden rounded-xl bg-background">
              <Image
                src={model.image.src}
                alt={model.image.alt}
                fill
                sizes="90vw"
                className="object-contain"
                unoptimized
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <Button
                aria-label="Ảnh trước trong thư viện"
                onClick={model.previous}
              >
                <ChevronLeft />
                Trước
              </Button>
              <span className="text-sm text-muted">
                {(model.index ?? 0) + 1} / {HOMESTAY.images.length}
              </span>
              <Button
                aria-label="Ảnh tiếp theo trong thư viện"
                onClick={model.next}
              >
                Sau
                <ChevronRight />
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </section>
  );
}
