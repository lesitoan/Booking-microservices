import { AlertCircle } from "lucide-react";
import { errorMessage } from "@/lib/api-error";
export function ApiError({ error }: { error?: unknown }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl bg-danger-bg p-3 text-sm text-danger"
    >
      <AlertCircle size={18} className="mt-0.5 shrink-0" />
      <span>{errorMessage(error)}</span>
    </div>
  );
}
