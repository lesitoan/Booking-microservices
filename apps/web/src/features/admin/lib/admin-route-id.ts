import { notFound } from "next/navigation";
import { z } from "zod";

export async function adminRouteId(params: Promise<{ id: string }>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return id;
}
