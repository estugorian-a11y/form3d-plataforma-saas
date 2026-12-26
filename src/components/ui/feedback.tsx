import type { ReactNode } from "react";
import { brand, supportHref } from "@/lib/brand";
import { cn } from "@/utils/cn";
import { Button, buttonClass } from "./button";

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("animate-shimmer rounded-md bg-sunken", className)} />;

export function EmptyState({ icon, title, children, action, className }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-14 text-center", className)}>
      {icon && <div className="mb-4 text-ink-3 [&_svg]:size-7 [&_svg]:stroke-[1.4]">{icon}</div>}
      <h2 className="heading text-base text-ink">{title}</h2>
      {children && <div className="mt-1.5 max-w-sm text-sm text-ink-2">{children}</div>}
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ title, children, onRetry, className }: { title: string; children?: ReactNode; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cn("flex flex-col items-center px-6 py-14 text-center", className)}>
      <h2 className="heading text-base text-ink">{title}</h2>
      {children && <div className="mt-1.5 max-w-sm text-sm text-ink-2">{children}</div>}
      <div className="mt-5 flex gap-2">
        {onRetry && (
          <Button variant="primary" onClick={onRetry}>
            Retry
          </Button>
        )}
        <a href={supportHref(`${brand.name}: ${title}`)} className={buttonClass()}>
          Contact support
        </a>
      </div>
    </div>
  );
}

const TONES = {
  neutral: "bg-sunken text-ink-2",
  accent: "bg-accent-soft text-accent-ink",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
} as const;

export const Badge = ({ tone = "neutral", children, className }: { tone?: keyof typeof TONES; children: ReactNode; className?: string }) => (
  <span className={cn("inline-flex h-5 items-center gap-1.5 rounded px-1.5 text-xs font-medium whitespace-nowrap", TONES[tone], className)}>{children}</span>
);

export function Notice({ tone = "neutral", title, children, action, className }: { tone?: keyof typeof TONES; title?: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg px-4 py-3 text-sm", TONES[tone], className)}>
      <div className="min-w-0 flex-1 basis-60">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && "mt-0.5")}>{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function Meter({ label, value, max, display }: { label: string; value: number; max: number; display: string }) {
  const ratio = max === Infinity ? 0 : Math.min(1, max ? value / max : 0);
  return (
    <div>
      <div className="mb-1.5 flex justify-between gap-3 text-sm">
        <span className="text-ink-2">{label}</span>
        <span className="tnum text-ink">{display}</span>
      </div>
      <div role="meter" aria-label={label} aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100} aria-valuetext={display} className="h-1 overflow-hidden rounded-full bg-line">
        <div className={cn("h-full rounded-full", ratio >= 0.9 ? "bg-danger" : "bg-accent")} style={{ width: `${Math.max(ratio * 100, value > 0 ? 1.5 : 0)}%` }} />
      </div>
    </div>
  );
}
