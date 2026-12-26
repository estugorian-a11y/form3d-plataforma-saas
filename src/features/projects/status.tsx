import type { ProjectSummary } from "@/server/services/projects";
import { cn } from "@/utils/cn";

export const STATUS: Record<ProjectSummary["status"], { label: string; dot: string }> = {
  DRAFT: { label: "Draft", dot: "border border-ink-3" },
  IN_PROGRESS: { label: "In progress", dot: "bg-warning" },
  READY: { label: "Ready", dot: "bg-mark" },
  PUBLISHED: { label: "Published", dot: "bg-success" },
};

export const StatusLabel = ({ status, className }: { status: ProjectSummary["status"]; className?: string }) => (
  <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap", className)}>
    <span aria-hidden className={cn("size-1.5 rounded-full", STATUS[status].dot)} />
    {STATUS[status].label}
  </span>
);
