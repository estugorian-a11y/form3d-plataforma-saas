import { brand } from "@/lib/brand";
import { cn } from "@/utils/cn";

/** A solid with its width and height dimensioned: the product in one mark. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={cn("size-6", className)}>
      <rect x="2" y="2" width="14" height="14" rx="2.5" fill="currentColor" />
      <path d="M21.5 2.75v12.5M19.75 2.75h3.5M19.75 15.25h3.5M2.75 21.5h12.5M2.75 19.75v3.5M15.25 19.75v3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-ink", className)}>
      <Mark className="size-5 text-accent" />
      {compact ? (
        <span className="sr-only">{brand.name}</span>
      ) : (
        <span className="text-[0.95rem] font-bold tracking-[0.01em] [font-stretch:118%]">{brand.name}</span>
      )}
    </span>
  );
}
