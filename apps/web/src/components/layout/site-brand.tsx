import Link from "next/link";
import { Leaf } from "lucide-react";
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
      <span
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-full",
          inverse ? "bg-white/10" : "bg-primary-light",
        )}
      >
        <Leaf size={25} strokeWidth={1.5} aria-hidden />
      </span>
      <span className="min-w-0 font-serif text-xl leading-tight font-semibold italic sm:text-2xl">
        {HOMESTAY.name}
      </span>
    </Link>
  );
}
