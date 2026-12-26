import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AppShell } from "@/features/shell/app-shell";
import { loadWorkspace } from "@/features/workspace/load";
import { listProjects } from "@/server/services/projects";
import { listWorkspaces } from "@/server/services/workspaces";

export default async function WorkspaceLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, actor, workspace } = await loadWorkspace(slug);
  const [workspaces, projects, jar] = await Promise.all([listWorkspaces(user.id), listProjects(actor, { take: 100 }), cookies()]);
  return (
    <AppShell
      workspace={{ id: workspace.id, name: workspace.name, slug: workspace.slug }}
      workspaces={workspaces}
      user={{ id: user.id, name: user.name, email: user.email }}
      role={actor.role}
      plan={actor.plan.id}
      projects={projects.map(({ id, name }) => ({ id, name }))}
      initialCollapsed={jar.get("sidebar")?.value === "collapsed"}
    >
      {children}
    </AppShell>
  );
}
