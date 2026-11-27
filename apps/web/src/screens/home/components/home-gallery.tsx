"use client";
import Image from "next/image";
import { Images, Maximize2 } from "lucide-react";
import { HOMESTAY } from "@/lib/constants/homestay";
import { Button } from "@/components/ui/button";
import { ImageGalleryDialog } from "@/components/ui/image-gallery-dialog";
import { useImageGallery } from "@/hooks/use-image-gallery";
import { SectionHeading } from "./section-heading";
export function HomeGallery() {
  const model = useImageGallery(HOMESTAY.images);
  return (
    <section
      id="khong-gian"
      className="space-y-6 border-t border-border-strong py-12 sm:py-16"
    >
      <SectionHeading
        title="Không gian tại Làng Lá"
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
      <ImageGalleryDialog gallery={model} title="Không gian Làng Lá HomeStay" />
    </section>
  );
}
