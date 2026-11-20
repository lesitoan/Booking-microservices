import type { ButtonHTMLAttributes } from "react";
import { Slot } from "@radix-ui/react-slot";
import { LoaderCircle } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";
export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-xl text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:bg-primary-hover",
        outline: "border border-border-strong bg-surface hover:bg-background",
        secondary: "bg-secondary hover:bg-border-strong",
        ghost: "hover:bg-background",
        image:
          "rounded-full border border-white/50 bg-black/15 text-white hover:bg-black/35",
        danger: "bg-danger-bg text-danger hover:bg-danger/15",
      },
      size: {
        default: "h-11 px-4 md:h-10",
        sm: "h-9 px-3",
        icon: "size-11 md:size-10",
      },
    },
    defaultVariants: { variant: "outline", size: "default" },
  },
);
export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    loading?: boolean;
    asChild?: boolean;
  };
export function Button({
  variant,
  size,
  loading,
  disabled,
  asChild,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  if (asChild)
    return (
      <Slot
        className={cn(buttonVariants({ variant, size }), className)}
        aria-disabled={disabled || loading || undefined}
        {...props}
      >
        {children}
      </Slot>
    );
  const Component = "button";
  return (
    <Component
      className={cn(buttonVariants({ variant, size }), className)}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </Component>
  );
}
