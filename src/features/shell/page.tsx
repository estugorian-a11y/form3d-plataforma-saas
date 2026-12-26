import type { ReactNode } from "react";
import { cn } from "@/utils/cn";

/** Consistent title, actions and width for every workspace page. */
export function Page({ title, description, actions, children, narrow = false }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; narrow?: boolean }) {
  return (
    <div className={cn("mx-auto w-full px-5 pt-8 pb-16 sm:px-8 lg:pt-10", narrow ? "max-w-4xl" : "max-w-300")}>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="heading text-2xl leading-tight">{title}</h1>
          {description && <p className="mt-1.5 max-w-xl text-sm text-ink-2">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}
