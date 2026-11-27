"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { useImageGallery } from "@/hooks/use-image-gallery";
import { Button } from "./button";
import { Dialog } from "./dialog";

export function ImageGalleryDialog({
  gallery,
  title,
}: {
  gallery: ReturnType<typeof useImageGallery>;
  title: string;
}) {
  const { image, index, count, previous, next, close } = gallery;
  return (
    <Dialog
      open={!!image}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title={title}
      description="Dùng phím mũi tên để chuyển ảnh."
      size="wide"
    >
      {image && index !== null && (
        <div className="space-y-4">
          <div className="relative h-[55dvh] overflow-hidden bg-background">
            <Image
              src={image.src}
              alt={image.alt}
              fill
              sizes="90vw"
              className="object-contain"
              unoptimized
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <Button aria-label="Ảnh trước trong thư viện" onClick={previous}>
              <ChevronLeft aria-hidden />
              Trước
            </Button>
            <span aria-live="polite" className="text-sm text-muted">
              {index + 1} / {count}
            </span>
            <Button aria-label="Ảnh tiếp theo trong thư viện" onClick={next}>
              Sau
              <ChevronRight aria-hidden />
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
