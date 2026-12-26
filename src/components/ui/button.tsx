import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/utils/cn";

const VARIANTS = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-sunken",
  ghost: "text-ink-2 hover:bg-sunken hover:text-ink",
  danger: "bg-danger text-surface hover:opacity-90",
  inverse: "bg-ink text-surface hover:opacity-90",
} as const;

const SIZES = {
  sm: "h-7 gap-1.5 px-2.5 text-xs",
  md: "h-8.5 gap-2 px-3.5 text-sm",
  lg: "h-11 gap-2 px-5 text-base",
  icon: "size-8 justify-center",
  "icon-sm": "size-7 justify-center",
} as const;

export interface ButtonStyle {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
}

export const buttonClass = ({ variant = "secondary", size = "md" }: ButtonStyle = {}, className?: string) =>
  cn(
    "inline-flex shrink-0 select-none items-center justify-center rounded-md font-medium whitespace-nowrap transition-[background-color,color,transform,opacity] duration-100 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
    VARIANTS[variant],
    SIZES[size],
    className,
  );

export function Button({ variant, size, className, pending = false, children, disabled, type = "button", ...props }: ComponentProps<"button"> & ButtonStyle & { pending?: boolean }) {
  return (
    <button type={type} className={buttonClass({ variant, size }, className)} disabled={disabled || pending} aria-busy={pending || undefined} {...props}>
      {pending && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant, size, className, ...props }: ComponentProps<typeof Link> & ButtonStyle) {
  return <Link className={buttonClass({ variant, size }, className)} {...props} />;
}

/** Icon-only button. The label is required because there is no visible text. */
export function IconButton({ label, variant = "ghost", size = "icon", active, className, ...props }: Omit<ComponentProps<typeof Button>, "aria-label"> & { label: string; active?: boolean }) {
  return (
    <Button
      aria-label={label}
      aria-pressed={active}
      variant={variant}
      size={size}
      className={cn("px-0", active && "bg-accent-soft text-accent-ink hover:bg-accent-soft hover:text-accent-ink", className)}
      {...props}
    />
  );
}
