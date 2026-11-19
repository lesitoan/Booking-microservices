import Image from "next/image";
import { BedDouble } from "lucide-react";
export function RoomPhoto({
  url,
  code,
  large = false,
}: {
  url?: string;
  code: string;
  large?: boolean;
}) {
  return (
    <div
      className={
        "relative overflow-hidden bg-primary-light " +
        (large ? "aspect-[16/9] rounded-2xl" : "aspect-[4/3]")
      }
    >
      {url && /^https?:\/\//.test(url) ? (
        <Image
          src={url}
          alt={"Phòng " + code}
          fill
          sizes={
            large
              ? "(max-width:768px) 100vw, 60vw"
              : "(max-width:640px) 100vw, (max-width:1024px) 50vw, 25vw"
          }
          className="object-cover"
          unoptimized
        />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-3 text-primary">
          <BedDouble size={large ? 64 : 40} strokeWidth={1.3} aria-hidden />
          <span className="text-xs text-muted">Chưa có ảnh phòng</span>
        </div>
      )}
    </div>
  );
}
