"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { Segmented } from "@/components/ui/controls";
import { Select } from "@/components/ui/field";
import { cn } from "@/utils/cn";

export function AnalyticsFilters({ range, project, projects }: { range: "7" | "30" | "90"; project: string; projects: { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const apply = (next: { range?: string; project?: string }) => {
    const query = new URLSearchParams({ days: next.range ?? range });
    const chosen = next.project ?? project;
    if (chosen) query.set("project", chosen);
    startTransition(() => router.replace(`${pathname}?${query}`, { scroll: false }));
  };
  return (
    <div className={cn("flex flex-wrap items-center gap-2 transition-opacity", pending && "opacity-60")} aria-busy={pending}>
      <Segmented
        label="Period"
        value={range}
        onChange={(value) => apply({ range: value })}
        options={[
          { value: "7", label: "7 days" },
          { value: "30", label: "30 days" },
          { value: "90", label: "90 days" },
        ]}
      />
      <Select aria-label="Project" value={project} onChange={(event) => apply({ project: event.target.value })} className="w-52">
        <option value="">All projects</option>
        {projects.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </Select>
    </div>
  );
}
