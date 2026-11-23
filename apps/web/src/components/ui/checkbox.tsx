import type { ComponentProps } from "react";
import { Check } from "lucide-react";

export function Checkbox({
  children,
  ...props
}: Omit<ComponentProps<"input">, "type" | "children" | "className"> & {
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-h-9 w-fit cursor-pointer items-center gap-2 text-sm">
      <span className="relative grid size-4 shrink-0 place-items-center">
        <input
          {...props}
          type="checkbox"
          className="peer size-4 cursor-pointer appearance-none rounded border border-border-strong bg-surface checked:border-primary checked:bg-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 forced-colors:appearance-auto"
        />
        <Check
          size={12}
          strokeWidth={3}
          aria-hidden
          className="pointer-events-none absolute invisible text-primary-foreground peer-checked:visible forced-colors:hidden"
        />
      </span>
      {children}
    </label>
  );
}
