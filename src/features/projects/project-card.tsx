import Link from "next/link";
import type { ProjectSummary } from "@/server/services/projects";
import { formatRelative, pluralize } from "@/utils/format";
import { ProjectMenu } from "./project-menu";
import { StatusLabel } from "./status";
import { Thumbnail } from "./thumbnail";

export function ProjectCard({ project, eager }: { project: ProjectSummary; eager?: boolean }) {
  return (
    <article className="group relative">
      <Thumbnail assetId={project.thumbnailAssetId} eager={eager} className="aspect-4/3 rounded-lg transition-[filter] duration-150 group-hover:brightness-[0.97]" />
      <div className="mt-2.5 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold">
            {project.archivedAt ? (
              project.name
            ) : (
              // The whole card opens the project; the menu sits above this layer.
              <Link href={`/editor/${project.id}`} className="outline-offset-4 after:absolute after:inset-0">
                {project.name}
              </Link>
            )}
          </h3>
          <p className="mt-0.5 flex flex-wrap gap-x-2.5 text-xs text-ink-3">
            <StatusLabel status={project.status} />
            <span suppressHydrationWarning>Edited {formatRelative(project.updatedAt)}</span>
            {project._count.configurations > 0 && <span>{pluralize(project._count.configurations, "variant")}</span>}
          </p>
        </div>
        <ProjectMenu project={project} className="relative z-10 -mr-1" />
      </div>
    </article>
  );
}
