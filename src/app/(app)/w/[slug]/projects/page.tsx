import type { Metadata } from "next";
import { NewProjectButton, ProjectBrowser } from "@/features/projects/project-browser";
import { Page } from "@/features/shell/page";
import { loadWorkspace } from "@/features/workspace/load";
import { listProjects } from "@/server/services/projects";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { actor } = await loadWorkspace((await params).slug);
  const [active, archived] = await Promise.all([listProjects(actor, { take: 1000 }), listProjects(actor, { archived: true, take: 1000 })]);
  return (
    <Page title="Projects" actions={<NewProjectButton />}>
      <ProjectBrowser projects={[...active, ...archived]} />
    </Page>
  );
}
