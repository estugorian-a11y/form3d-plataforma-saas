"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { askAssistant, askSchema } from "@/server/ai";
import { authorize, authorizeProject } from "@/server/authz";
import { userAction } from "@/server/http/action";
import * as configurations from "@/server/services/configurations";
import * as projects from "@/server/services/projects";
import * as share from "@/server/services/share";

const inProject = z.object({ projectId: z.string() });
const refresh = () => revalidatePath("/w/[slug]", "layout");

export const createProject = userAction(projects.createProjectSchema.omit({ document: true }).extend({ workspaceId: z.string() }), async ({ workspaceId, ...input }, user) => {
  const { id } = await projects.createProject(await authorize(user.id, workspaceId, "project:create"), input);
  refresh();
  return { id };
});

/** Starts a project with a library model already in the scene. */
export const createProjectFromModel = userAction(z.object({ workspaceId: z.string(), modelId: z.string() }), async ({ workspaceId, modelId }, user) => {
  const actor = await authorize(user.id, workspaceId, "project:create");
  const { id } = await projects.createProjectFromModel(actor, modelId);
  refresh();
  return { id };
});

export const updateProject = userAction(inProject.extend(projects.updateProjectSchema.shape), async ({ projectId, ...input }, user) => {
  await projects.updateProject(await authorizeProject(user.id, projectId, "project:edit"), projectId, input);
  refresh();
});

export const duplicateProject = userAction(inProject, async ({ projectId }, user) => {
  const { id } = await projects.duplicateProject(await authorizeProject(user.id, projectId, "project:create"), projectId);
  refresh();
  return { id };
});

export const setProjectArchived = userAction(inProject.extend({ archived: z.boolean() }), async ({ projectId, archived }, user) => {
  await projects.setArchived(await authorizeProject(user.id, projectId, "project:edit"), projectId, archived);
  refresh();
});

export const deleteProject = userAction(inProject, async ({ projectId }, user) => {
  await projects.deleteProject(await authorizeProject(user.id, projectId, "project:edit"), projectId);
  refresh();
});

export const getProjectAccess = userAction(inProject, async ({ projectId }, user) => {
  const actor = await authorizeProject(user.id, projectId, "project:read");
  const [project, { listMembers }] = await Promise.all([projects.getProject(actor, projectId), import("@/server/services/members")]);
  return {
    visibility: project.visibility,
    ownerId: project.ownerId,
    memberIds: project.members.map((member) => member.userId),
    people: (await listMembers(actor)).map(({ userId, name, email, role }) => ({ userId, name, email, role })),
    restrictedAvailable: actor.plan.limits.restrictedProjects,
  };
});

export const setProjectAccess = userAction(inProject.extend(projects.projectAccessSchema.shape), async ({ projectId, ...input }, user) => {
  await projects.setProjectAccess(await authorizeProject(user.id, projectId, "project:edit"), projectId, input);
  refresh();
});

// ───────────── Versions and publishing ─────────────

export const listVersions = userAction(inProject, async ({ projectId }, user) =>
  projects.listVersions(await authorizeProject(user.id, projectId, "project:read"), projectId),
);

export const saveVersion = userAction(inProject.extend({ label: z.string().trim().max(80).optional() }), async ({ projectId, label }, user) => {
  const { version, created } = await projects.createVersion(await authorizeProject(user.id, projectId, "project:edit"), projectId, label || undefined);
  return { number: version.number, created };
});

export const restoreVersion = userAction(inProject.extend({ versionId: z.string() }), async ({ projectId, versionId }, user) =>
  projects.restoreVersion(await authorizeProject(user.id, projectId, "project:edit"), projectId, versionId),
);

export const publishProject = userAction(inProject, async ({ projectId }, user) => {
  const result = await projects.publishProject(await authorizeProject(user.id, projectId, "project:publish"), projectId);
  refresh();
  return result;
});

export const unpublishProject = userAction(inProject, async ({ projectId }, user) => {
  await projects.unpublishProject(await authorizeProject(user.id, projectId, "project:publish"), projectId);
  refresh();
});

// ───────────── Configurations ─────────────

const inConfiguration = inProject.extend({ id: z.string() });

export const createConfiguration = userAction(inProject.extend(configurations.createConfigurationSchema.shape), async ({ projectId, ...input }, user) =>
  configurations.createConfiguration(await authorizeProject(user.id, projectId, "project:edit"), projectId, input),
);

export const updateConfiguration = userAction(inConfiguration.extend(configurations.updateConfigurationSchema.shape), async ({ projectId, id, ...input }, user) =>
  configurations.updateConfiguration(await authorizeProject(user.id, projectId, "project:edit"), projectId, id, input),
);

export const duplicateConfiguration = userAction(inConfiguration, async ({ projectId, id }, user) =>
  configurations.duplicateConfiguration(await authorizeProject(user.id, projectId, "project:edit"), projectId, id),
);

export const deleteConfiguration = userAction(inConfiguration, async ({ projectId, id }, user) =>
  configurations.deleteConfiguration(await authorizeProject(user.id, projectId, "project:edit"), projectId, id),
);

// ───────────── Sharing ─────────────

export const listShareLinks = userAction(inProject, async ({ projectId }, user) =>
  share.listShareLinks(await authorizeProject(user.id, projectId, "project:read"), projectId),
);

export const createShareLink = userAction(inProject.extend(share.createShareSchema.shape), async ({ projectId, ...input }, user) => {
  const link = await share.createShareLink(await authorizeProject(user.id, projectId, "share:manage"), projectId, input);
  refresh();
  return link;
});

export const updateShareLink = userAction(inConfiguration.extend(share.updateShareSchema.shape), async ({ projectId, id, ...input }, user) => {
  const link = await share.updateShareLink(await authorizeProject(user.id, projectId, "share:manage"), id, input);
  refresh();
  return link;
});

export const revokeShareLink = userAction(inConfiguration, async ({ projectId, id }, user) => {
  await share.revokeShareLink(await authorizeProject(user.id, projectId, "share:manage"), id);
  refresh();
});

// ───────────── Assistant ─────────────

export const askProjectAssistant = userAction(inProject.extend(askSchema.shape), async ({ projectId, ...input }, user) =>
  askAssistant(await authorizeProject(user.id, projectId, "assistant:use"), projectId, input),
);
