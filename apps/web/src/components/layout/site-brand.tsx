import Link from "next/link";
import Image from "next/image";
import { HOMESTAY } from "@/lib/constants/homestay";
import { cn } from "@/lib/cn";
export function SiteBrand({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link
      href="/"
      aria-label={HOMESTAY.name + " — Trang chủ"}
      className={cn(
        "inline-flex min-h-11 min-w-0 max-w-full items-center gap-3",
        inverse ? "text-white" : "text-primary",
      )}
    >
      <Image
        src={HOMESTAY.logo}
        alt=""
        width={56}
        height={56}
        className="size-12 shrink-0 object-contain sm:size-14"
      />
      <span className="min-w-0 font-serif text-xl leading-tight font-semibold italic sm:text-2xl">
        {HOMESTAY.name}
      </span>
    </Link>
  );
}
