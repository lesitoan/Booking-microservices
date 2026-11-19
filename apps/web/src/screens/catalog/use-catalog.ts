"use client";
import { useRouter, useSearchParams } from "next/navigation";
import {
  usePropertyQuery,
  useRoomsQuery,
} from "@/features/catalog/api/catalog-api";
import {
  parseStay,
  stayParams,
  type StaySearch,
} from "@/features/catalog/lib/stay-search";
export function useCatalog() {
  const params = useSearchParams();
  const router = useRouter();
  const parsed = parseStay(params);
  const page = Math.max(1, Number(params.get("page")) || 1);
  const stay = parsed.success ? parsed.data : undefined;
  const property = usePropertyQuery();
  const rooms = useRoomsQuery({ ...stay, page, pageSize: 12 });
  const query = stay ? stayParams(stay) : "";
  const hasInvalidFilters =
    !!(params.get("checkIn") || params.get("checkOut")) && !parsed.success;
  return {
    property,
    rooms,
    stay,
    query,
    page,
    hasInvalidFilters,
    search: (v: StaySearch) => router.push("/?" + stayParams(v)),
    setPage: (v: number) =>
      router.push("/?" + (query ? query + "&" : "") + "page=" + v),
  };
}
