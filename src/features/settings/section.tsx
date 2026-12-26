import type { ReactNode } from "react";

/** Explanation on the left, controls on the right. */
export const SettingsSection = ({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) => (
  <section className="grid gap-x-10 gap-y-4 border-b border-line py-8 first:pt-0 last:border-0 md:grid-cols-[14rem_minmax(0,1fr)]">
    <div>
      <h2 className="font-semibold">{title}</h2>
      {description && <p className="mt-1 text-ink-3">{description}</p>}
    </div>
    <div className="min-w-0">{children}</div>
  </section>
);
