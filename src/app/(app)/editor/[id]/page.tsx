import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db/client";
import { EditorLoader } from "@/features/editor/editor-loader";
import { parseDocument } from "@/features/scene/document/schema";
import { AppError } from "@/lib/result";
import { can } from "@/lib/permissions";
import { assistant } from "@/server/ai";
import { requirePageUser } from "@/server/auth/session";
import { authorizeProject } from "@/server/authz";
import { generationStatus } from "@/server/generation";
import { listConfigurations } from "@/server/services/configurations";
import { listMaterials, listModels } from "@/server/services/library";
import { getProject } from "@/server/services/projects";

type Props = { params: Promise<{ id: string }> };

const load = cache(async (id: string) => {
  const user = await requirePageUser(`/editor/${id}`);
  try {
    const actor = await authorizeProject(user.id, id, "project:read");
    return { user, actor, project: await getProject(actor, id) };
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load((await params).id)).project.name };
}

export default async function EditorPage({ params }: Props) {
  const { id } = await params;
  const { user, actor, project } = await load(id);
  const workspace = await db.workspace.findUniqueOrThrow({ where: { id: actor.workspaceId }, select: { id: true, name: true, slug: true } });
  if (project.archivedAt) redirect(`/w/${workspace.slug}/projects`);
  const [configurations, models, materials, generation] = await Promise.all([listConfigurations(actor, id), listModels(actor), listMaterials(actor), generationStatus()]);
  return (
    <EditorLoader
      key={project.id}
      project={{ id: project.id, name: project.name, published: project.status === "PUBLISHED", revision: project.revision, hasThumbnail: Boolean(project.thumbnailAssetId) }}
      document={parseDocument(project.document)}
      workspace={workspace}
      editable={can(actor.role, "project:edit")}
      unit={user.unit}
      configurations={configurations}
      models={models}
      materials={materials}
      assistantUsesModel={assistant().usesModel}
      generation={generation}
    />
  );
}
