import "server-only";
import { z } from "zod";
import { db, type Prisma } from "@/db/client";
import { createDocument, createModelObject, createTemplateObject } from "@/features/scene/document/create";
import { parseDocument, type SceneDocument } from "@/features/scene/document/schema";
import { describeChanges } from "@/features/scene/document/describe";
import { collectReferences } from "@/features/scene/document/references";
import { findTemplate } from "@/features/scene/templates";
import type { LengthUnit } from "@/features/scene/units";
import { can } from "@/lib/permissions";
import { AppError, notFound } from "@/lib/result";
import { assertCan, projectScope, type Actor } from "../authz";
import { recordActivity } from "./activity";
import { assertAssetsOwned, destroyAssetById, storeThumbnail, toJson } from "./assets";
import { modelStatsSchema } from "./model-stats";
import { notifyWorkspace } from "./notifications";

export const projectName = z.string().trim().min(1, "Enter a name.").max(120, "Use up to 120 characters.");
export const projectStatus = z.enum(["DRAFT", "IN_PROGRESS", "READY"]);

export const createProjectSchema = z.object({
  name: projectName,
  description: z.string().trim().max(1000).default(""),
  templateId: z.string().max(64).nullish(),
  document: z.unknown().optional(),
});

const listSelect = {
  id: true,
  name: true,
  description: true,
  status: true,
  visibility: true,
  thumbnailAssetId: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
  publishedAt: true,
  owner: { select: { id: true, name: true, email: true } },
  _count: { select: { configurations: true, versions: true, models: true } },
} satisfies Prisma.ProjectSelect;

export type ProjectSummary = Prisma.ProjectGetPayload<{ select: typeof listSelect }>;

export async function listProjects(
  actor: Actor,
  filter: { search?: string; status?: ProjectSummary["status"]; archived?: boolean; take?: number; sort?: "updated" | "created" | "name" } = {},
): Promise<ProjectSummary[]> {
  return db.project.findMany({
    where: {
      AND: [
        projectScope(actor),
        {
          archivedAt: filter.archived ? { not: null } : null,
          status: filter.status,
          name: filter.search ? { contains: filter.search, mode: "insensitive" } : undefined,
        },
      ],
    },
    orderBy: filter.sort === "name" ? { name: "asc" } : filter.sort === "created" ? { createdAt: "desc" } : { updatedAt: "desc" },
    take: filter.take ?? 200,
    select: listSelect,
  });
}

export async function getProjectSummary(actor: Actor, id: string): Promise<ProjectSummary> {
  const project = await db.project.findFirst({ where: { AND: [{ id }, projectScope(actor)] }, select: listSelect });
  if (!project) throw notFound("project");
  return project;
}

/** Loads a project the actor can see, or throws NOT_FOUND. */
export async function getProject(actor: Actor, id: string) {
  const project = await db.project.findFirst({
    where: { AND: [{ id }, projectScope(actor)] },
    include: { owner: { select: { id: true, name: true, email: true } }, members: { select: { userId: true } }, publishedVersion: { select: { id: true, number: true } } },
  });
  if (!project) throw notFound("project");
  return project;
}

export const projectCount = (workspaceId: string) => db.project.count({ where: { workspaceId, archivedAt: null } });

async function assertProjectCapacity(actor: Actor): Promise<void> {
  const limit = actor.plan.limits.projects;
  if (limit !== Infinity && (await projectCount(actor.workspaceId)) >= limit) {
    throw new AppError("LIMIT", `The ${actor.plan.name} plan includes ${limit} active projects. Archive one or change plan to add more.`);
  }
}

export async function createProject(actor: Actor, input: z.output<typeof createProjectSchema>) {
  assertCan(actor, "project:create");
  await assertProjectCapacity(actor);
  let document: SceneDocument;
  if (input.document !== undefined) {
    document = parseDocument(input.document);
  } else if (input.templateId) {
    if (!findTemplate(input.templateId)) throw new AppError("VALIDATION", "Choose a template from the list.");
    document = createDocument([createTemplateObject(input.templateId)]);
  } else {
    document = createDocument();
  }
  const { assetIds, modelIds } = collectReferences(document);
  await assertAssetsOwned(actor.workspaceId, assetIds);
  const project = await db.project.create({
    data: {
      workspaceId: actor.workspaceId,
      ownerId: actor.userId,
      name: input.name,
      description: input.description,
      document: toJson(document),
      models: { create: modelIds.map((modelId) => ({ modelId })) },
    },
  });
  await recordActivity(actor, "project.created", project.name, project.id);
  return project;
}

export async function createProjectFromModel(actor: Actor, modelId: string) {
  const model = await db.model.findFirst({ where: { id: modelId, workspaceId: actor.workspaceId }, include: { versions: { orderBy: { number: "desc" }, take: 1 } } });
  const version = model?.versions[0];
  if (!model || !version) throw notFound("model");
  const { size } = modelStatsSchema.parse(version.stats);
  const document = createDocument([createModelObject(model.name, { modelId, versionId: version.id, assetId: version.assetId, size })]);
  return createProject(actor, { name: model.name, description: "", document });
}

export const updateProjectSchema = z.object({
  name: projectName.optional(),
  description: z.string().trim().max(1000).optional(),
  status: projectStatus.optional(),
});

export async function updateProject(actor: Actor, id: string, input: z.output<typeof updateProjectSchema>) {
  assertCan(actor, "project:edit");
  const project = await getProject(actor, id);
  if (input.status && project.status === "PUBLISHED") {
    throw new AppError("CONFLICT", "Unpublish this project before changing its status.");
  }
  return db.project.update({ where: { id }, data: input, select: listSelect });
}

export async function duplicateProject(actor: Actor, id: string) {
  assertCan(actor, "project:create");
  await assertProjectCapacity(actor);
  const source = await db.project.findFirst({
    where: { AND: [{ id }, projectScope(actor)] },
    include: { configurations: { orderBy: { position: "asc" } }, models: true },
  });
  if (!source) throw notFound("project");
  const copy = await db.project.create({
    data: {
      workspaceId: actor.workspaceId,
      ownerId: actor.userId,
      name: `${source.name} copy`.slice(0, 120),
      description: source.description,
      visibility: source.visibility,
      document: toJson(source.document),
      models: { create: source.models.map(({ modelId }) => ({ modelId })) },
      configurations: {
        create: source.configurations.map(({ name, state, position }) => ({
          name,
          state: toJson(state),
          position,
          createdById: actor.userId,
          versions: { create: { number: 1, state: toJson(state), changes: [], createdById: actor.userId } },
        })),
      },
    },
  });
  await recordActivity(actor, "project.duplicated", source.name, copy.id);
  return copy;
}

export async function setArchived(actor: Actor, id: string, archived: boolean): Promise<void> {
  assertCan(actor, "project:edit");
  const project = await getProject(actor, id);
  if (Boolean(project.archivedAt) === archived) return;
  if (!archived) await assertProjectCapacity(actor);
  await db.project.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
  await recordActivity(actor, archived ? "project.archived" : "project.restored", project.name, id);
}

export async function deleteProject(actor: Actor, id: string): Promise<void> {
  assertCan(actor, "project:edit");
  const project = await getProject(actor, id);
  if (project.ownerId !== actor.userId && !can(actor.role, "project:delete-any")) {
    throw new AppError("FORBIDDEN", "Only the project owner or an admin can delete this project.");
  }
  const thumbnails = await db.configuration.findMany({ where: { projectId: id }, select: { thumbnailAssetId: true } });
  await db.project.delete({ where: { id } });
  await Promise.all([project.thumbnailAssetId, ...thumbnails.map((c) => c.thumbnailAssetId)].map(destroyAssetById));
  await recordActivity(actor, "project.deleted", project.name);
}

// ───────────── Access ─────────────

export const projectAccessSchema = z.object({ visibility: z.enum(["WORKSPACE", "RESTRICTED"]), memberIds: z.array(z.string()).max(200) });

export async function setProjectAccess(actor: Actor, id: string, input: z.output<typeof projectAccessSchema>): Promise<void> {
  assertCan(actor, "project:edit");
  const project = await getProject(actor, id);
  if (project.ownerId !== actor.userId && !can(actor.role, "project:read-all")) {
    throw new AppError("FORBIDDEN", "Only the project owner or an admin can change who has access.");
  }
  if (input.visibility === "RESTRICTED" && !actor.plan.limits.restrictedProjects) {
    throw new AppError("LIMIT", "Restricted projects are part of the Business plan.");
  }
  const members = await db.workspaceMember.findMany({ where: { workspaceId: actor.workspaceId, userId: { in: input.memberIds } }, select: { userId: true } });
  await db.project.update({
    where: { id },
    data: { visibility: input.visibility, members: { deleteMany: {}, create: input.visibility === "RESTRICTED" ? members : [] } },
  });
}

// ───────────── Document ─────────────

export const saveDocumentSchema = z.object({ baseRevision: z.int().nonnegative(), document: z.unknown() });

/** Writes the working draft if nobody else has written since `baseRevision`. Returns the new revision. */
export async function saveDocument(actor: Actor, id: string, input: z.output<typeof saveDocumentSchema>): Promise<{ revision: number }> {
  assertCan(actor, "project:edit");
  const project = await getProject(actor, id);
  if (project.archivedAt) throw new AppError("CONFLICT", "This project is archived. Restore it to make changes.");
  const document = parseDocument(input.document);
  const { assetIds, modelIds } = collectReferences(document);
  await assertAssetsOwned(actor.workspaceId, assetIds);
  const revision = input.baseRevision + 1;
  await db.$transaction(async (tx) => {
    const { count } = await tx.project.updateMany({
      where: { id, revision: input.baseRevision },
      data: { document: toJson(document), revision, status: project.status === "DRAFT" ? "IN_PROGRESS" : undefined },
    });
    if (!count) throw new AppError("CONFLICT", "Someone else changed this project while you were editing.");
    await tx.projectModel.deleteMany({ where: { projectId: id, modelId: { notIn: modelIds } } });
    if (modelIds.length) await tx.projectModel.createMany({ data: modelIds.map((modelId) => ({ projectId: id, modelId })), skipDuplicates: true });
  });
  return { revision };
}

export async function setProjectThumbnail(actor: Actor, id: string, bytes: Uint8Array): Promise<string> {
  assertCan(actor, "project:edit");
  const project = await getProject(actor, id);
  const asset = await storeThumbnail(actor, bytes, `${project.name} thumbnail`);
  // Raw update: a new thumbnail is not an edit, so it must not move the project to the top of the list.
  await db.$executeRaw`UPDATE "Project" SET "thumbnailAssetId" = ${asset.id} WHERE "id" = ${id}`;
  await destroyAssetById(project.thumbnailAssetId);
  return asset.id;
}

// ───────────── Versions ─────────────

export async function workspaceUnit(workspaceId: string): Promise<LengthUnit> {
  const workspace = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { defaultUnit: true } });
  return workspace.defaultUnit.toLowerCase() as LengthUnit;
}

export async function listVersions(actor: Actor, projectId: string) {
  const project = await getProject(actor, projectId);
  const versions = await db.projectVersion.findMany({
    where: { projectId },
    orderBy: { number: "desc" },
    take: 100,
    select: { id: true, number: true, label: true, changes: true, createdAt: true, createdBy: { select: { name: true, email: true } } },
  });
  return versions.map(({ createdBy, ...version }) => ({
    ...version,
    author: createdBy ? (createdBy.name ?? createdBy.email) : "API",
    published: version.id === project.publishedVersionId,
  }));
}

export type VersionSummary = Awaited<ReturnType<typeof listVersions>>[number];

/** Snapshots the draft. Returns the latest version unchanged when there is nothing new to record. */
export async function createVersion(actor: Actor, projectId: string, label?: string) {
  assertCan(actor, "project:edit");
  const project = await getProject(actor, projectId);
  const document = parseDocument(project.document);
  const previous = await db.projectVersion.findFirst({ where: { projectId }, orderBy: { number: "desc" } });
  const changes = previous ? describeChanges(parseDocument(previous.document), document, await workspaceUnit(actor.workspaceId)) : [];
  if (previous && !changes.length && !label) return { version: previous, created: false };
  const version = await db.projectVersion.create({
    data: { projectId, number: (previous?.number ?? 0) + 1, label, document: toJson(document), changes: changes.slice(0, 50), createdById: actor.userId },
  });
  await recordActivity(actor, "version.saved", `${project.name}, version ${version.number}`, projectId);
  return { version, created: true };
}

/** Puts an earlier version back as the draft and records that as a new version, so nothing is lost. */
export async function restoreVersion(actor: Actor, projectId: string, versionId: string) {
  assertCan(actor, "project:edit");
  const project = await getProject(actor, projectId);
  const target = await db.projectVersion.findFirst({ where: { id: versionId, projectId } });
  if (!target) throw notFound("version");
  // Keep unsaved work reachable before replacing it.
  await createVersion(actor, projectId);
  const document = parseDocument(target.document);
  await assertAssetsOwned(actor.workspaceId, collectReferences(document).assetIds);
  const { revision } = await db.project.update({ where: { id: projectId }, data: { document: toJson(document), revision: { increment: 1 } }, select: { revision: true } });
  await createVersion(actor, projectId, `Restored from version ${target.number}`);
  await recordActivity(actor, "version.restored", `${project.name}, version ${target.number}`, projectId);
  return { revision, document };
}

export async function publishProject(actor: Actor, projectId: string) {
  assertCan(actor, "project:publish");
  const project = await getProject(actor, projectId);
  if (!parseDocument(project.document).objects.some((object) => object.visible && object.source.type !== "group")) {
    throw new AppError("VALIDATION", "Add at least one visible object before publishing.");
  }
  const { version } = await createVersion(actor, projectId);
  await db.project.update({ where: { id: projectId }, data: { publishedVersionId: version.id, publishedAt: new Date(), status: "PUBLISHED" } });
  await recordActivity(actor, "project.published", project.name, projectId);
  await notifyWorkspace(actor, "projectPublished", { subject: `${project.name} was published`, body: [`Version ${version.number} of ${project.name} is now visible on its public links.`], projectId });
  return { versionId: version.id, number: version.number };
}

export async function unpublishProject(actor: Actor, projectId: string): Promise<void> {
  assertCan(actor, "project:publish");
  const project = await getProject(actor, projectId);
  await db.project.update({ where: { id: projectId }, data: { publishedVersionId: null, publishedAt: null, status: "READY" } });
  await recordActivity(actor, "project.unpublished", project.name, projectId);
}
