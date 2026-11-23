import type { ReactNode } from "react";
export function SectionHeading({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <h2 className="text-balance text-2xl font-semibold sm:text-3xl">
        {title}
      </h2>
      {action}
    </div>
  );
}
