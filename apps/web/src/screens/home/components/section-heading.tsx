import type { ReactNode } from "react";
export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-2">
        <p className="text-sm font-medium text-primary">{eyebrow}</p>
        <h2 className="text-balance text-2xl font-semibold sm:text-3xl">
          {title}
        </h2>
        {description && (
          <p className="max-w-2xl text-sm leading-6 text-muted">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}
