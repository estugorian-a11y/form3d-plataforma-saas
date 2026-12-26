import { cn } from "@/utils/cn";
import { initials } from "@/utils/format";

export const Avatar = ({ name, className }: { name: string; className?: string }) => (
  <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-2xs font-semibold text-accent-ink", className)}>
    {initials(name)}
  </span>
);
