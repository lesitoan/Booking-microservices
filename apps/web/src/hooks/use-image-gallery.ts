"use client";

import { useCallback, useEffect, useState } from "react";

type GalleryImage = { src: string; alt: string };

export function useImageGallery(images: readonly GalleryImage[]) {
  const [index, setIndex] = useState<number | null>(null);
  const count = images.length;
  const image = index === null ? undefined : images[index];
  const isOpen = !!image;

  const move = useCallback(
    (direction: number) => {
      setIndex((current) =>
        current === null || count < 2
          ? current
          : (current + direction + count) % count,
      );
    },
    [count],
  );

  useEffect(() => {
    if (!isOpen || count < 2) return;
    function changeImage(event: KeyboardEvent) {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      move(event.key === "ArrowRight" ? 1 : -1);
    }
    window.addEventListener("keydown", changeImage);
    return () => window.removeEventListener("keydown", changeImage);
  }, [isOpen, count, move]);

  return {
    index,
    count,
    image,
    open: (nextIndex: number) => setIndex(nextIndex),
    close: () => setIndex(null),
    next: () => move(1),
    previous: () => move(-1),
  };
}
