"use client";

import { FolderClosed, LayoutGrid, List, Plus } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { EmptyState } from "@/components/ui/feedback";
import { SearchInput, Select } from "@/components/ui/field";
import type { ProjectSummary } from "@/server/services/projects";
import { formatDate, formatRelative } from "@/utils/format";
import { useWorkspace } from "../shell/app-shell";
import { ProjectCard } from "./project-card";
import { ProjectMenu } from "./project-menu";
import { STATUS, StatusLabel } from "./status";
import { Thumbnail } from "./thumbnail";

type Filter = "ACTIVE" | "ARCHIVED" | ProjectSummary["status"];
type Sort = "updated" | "created" | "name";

const SORTS: Record<Sort, (a: ProjectSummary, b: ProjectSummary) => number> = {
  updated: (a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt),
  created: (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
  name: (a, b) => a.name.localeCompare(b.name),
};

export function ProjectBrowser({ projects }: { projects: ProjectSummary[] }) {
  const { can, createProject } = useWorkspace();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("ACTIVE");
  const [sort, setSort] = useState<Sort>("updated");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const query = useDeferredValue(search.trim().toLowerCase());

  const visible = useMemo(
    () =>
      projects
        .filter((p) => (filter === "ARCHIVED" ? p.archivedAt : !p.archivedAt && (filter === "ACTIVE" || p.status === filter)))
        .filter((p) => !query || `${p.name} ${p.description}`.toLowerCase().includes(query))
        .sort(SORTS[sort]),
    [projects, filter, query, sort],
  );

  if (!projects.length) {
    return (
      <EmptyState
        icon={<FolderClosed />}
        title="No projects yet"
        action={
          can("project:create") && (
            <Button variant="primary" onClick={() => createProject()}>
              <Plus />
              New project
            </Button>
          )
        }
      >
        A project holds one product: its 3D model, every variant you save, and the links you share.
      </EmptyState>
    );
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <SearchInput label="Search projects" value={search} onChange={(event) => setSearch(event.target.value)} className="w-full sm:w-64" />
        <Select aria-label="Status" value={filter} onChange={(event) => setFilter(event.target.value as Filter)} className="w-40">
          <option value="ACTIVE">All active</option>
          {Object.entries(STATUS).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
          <option value="ARCHIVED">Archived</option>
        </Select>
        <Select aria-label="Sort by" value={sort} onChange={(event) => setSort(event.target.value as Sort)} className="w-40">
          <option value="updated">Last edited</option>
          <option value="created">Newest</option>
          <option value="name">Name</option>
        </Select>
        <Segmented
          label="Layout"
          value={layout}
          onChange={setLayout}
          className="ml-auto hidden sm:flex"
          options={[
            { value: "grid", label: <LayoutGrid />, title: "Grid" },
            { value: "list", label: <List />, title: "List" },
          ]}
        />
      </div>
      {!visible.length ? (
        <EmptyState title={filter === "ARCHIVED" && !query ? "Nothing archived" : "No projects match"}>
          {filter === "ARCHIVED" && !query ? "Archived projects keep their data and do not count towards your plan." : "Try another name or status."}
        </EmptyState>
      ) : layout === "grid" ? (
        <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((project, i) => (
            <ProjectCard key={project.id} project={project} eager={i < 6} />
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-160 text-left">
            <thead className="text-xs text-ink-3">
              <tr className="border-b border-line [&_th]:py-2 [&_th]:font-normal">
                <th>Name</th>
                <th>Status</th>
                <th>Owner</th>
                <th>Created</th>
                <th>Edited</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((project) => (
                <tr key={project.id} className="border-b border-line [&_td]:py-2 [&_td]:pr-4">
                  <td>
                    <span className="flex items-center gap-3">
                      <Thumbnail assetId={project.thumbnailAssetId} className="h-9 w-12 shrink-0 rounded" />
                      {project.archivedAt ? (
                        <span className="font-medium">{project.name}</span>
                      ) : (
                        <Link href={`/editor/${project.id}`} className="font-medium underline-offset-2 hover:underline">
                          {project.name}
                        </Link>
                      )}
                    </span>
                  </td>
                  <td>
                    <StatusLabel status={project.status} />
                  </td>
                  <td className="text-ink-2">{project.owner?.name ?? project.owner?.email ?? "API"}</td>
                  <td className="text-ink-2">{formatDate(project.createdAt)}</td>
                  <td className="text-ink-2" suppressHydrationWarning>
                    {formatRelative(project.updatedAt)}
                  </td>
                  <td className="w-8 text-right">
                    <ProjectMenu project={project} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function NewProjectButton() {
  const { can, createProject } = useWorkspace();
  if (!can("project:create")) return null;
  return (
    <Button variant="primary" onClick={() => createProject()}>
      <Plus />
      New project
    </Button>
  );
}
