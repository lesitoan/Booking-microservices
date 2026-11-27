"use client";

import { Maximize2 } from "lucide-react";
import { ImageGalleryDialog } from "@/components/ui/image-gallery-dialog";
import { useImageGallery } from "@/hooks/use-image-gallery";
import { RoomPhoto } from "./room-photo";

export function RoomGallery({
  code,
  imageUrls,
}: {
  code: string;
  imageUrls: string[];
}) {
  const images = imageUrls
    .filter((url) => /^https?:\/\//.test(url))
    .map((src, index) => ({
      src,
      alt: "Phòng " + code + " · Ảnh " + (index + 1),
    }));
  const gallery = useImageGallery(images);
  if (images.length < 2)
    return <RoomPhoto url={images[0]?.src} code={code} large />;

  return (
    <div className="space-y-2">
      <button
        type="button"
        className="relative block w-full focus-visible:outline-primary"
        aria-label={`Xem ${images.length} ảnh phòng ${code}`}
        onClick={() => gallery.open(0)}
      >
        <RoomPhoto url={images[0].src} code={code} large />
        <span className="absolute right-3 bottom-3 inline-flex items-center gap-2 bg-black/65 px-3 py-2 text-sm text-white">
          <Maximize2 size={16} aria-hidden />
          Xem {images.length} ảnh
        </span>
      </button>
      <div className="grid grid-cols-5 gap-2">
        {images.map((image, index) => (
          <button
            key={image.alt}
            type="button"
            className="overflow-hidden hover:opacity-80 focus-visible:outline-primary"
            aria-label={"Xem " + image.alt}
            onClick={() => gallery.open(index)}
          >
            <RoomPhoto url={image.src} code={code} />
          </button>
        ))}
      </div>
      <ImageGalleryDialog gallery={gallery} title={"Ảnh phòng " + code} />
    </div>
  );
}
