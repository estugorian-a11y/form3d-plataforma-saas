"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authorize } from "@/server/authz";
import { checkGeneration, generate3DModel, generateSchema } from "@/server/generation";
import { userAction } from "@/server/http/action";
import * as assets from "@/server/services/assets";
import * as library from "@/server/services/library";

const inWorkspace = z.object({ workspaceId: z.string() });
const withId = inWorkspace.extend({ id: z.string() });
const refresh = () => revalidatePath("/w/[slug]", "layout");

export const createModel = userAction(inWorkspace.extend(library.createModelSchema.shape), async ({ workspaceId, ...input }, user) => {
  const model = await library.createModel(await authorize(user.id, workspaceId, "library:write"), input);
  refresh();
  return model;
});

export const addModelVersion = userAction(withId.extend(library.addModelVersionSchema.shape), async ({ workspaceId, id, ...input }, user) => {
  const model = await library.addModelVersion(await authorize(user.id, workspaceId, "library:write"), id, input);
  refresh();
  return model;
});

export const renameModel = userAction(withId.extend({ name: z.string().trim().min(1, "Enter a name.").max(120) }), async ({ workspaceId, id, name }, user) => {
  await library.renameModel(await authorize(user.id, workspaceId, "library:write"), id, name);
  refresh();
});

export const deleteModel = userAction(withId, async ({ workspaceId, id }, user) => {
  await library.deleteModel(await authorize(user.id, workspaceId, "library:write"), id);
  refresh();
});

export const listModels = userAction(inWorkspace, async ({ workspaceId }, user) => library.listModels(await authorize(user.id, workspaceId, "project:read")));

export const deleteTexture = userAction(withId, async ({ workspaceId, id }, user) => {
  await assets.deleteTexture(await authorize(user.id, workspaceId, "library:write"), id);
  refresh();
});

export const saveMaterial = userAction(inWorkspace.extend(library.saveMaterialSchema.shape), async ({ workspaceId, ...input }, user) =>
  library.saveMaterial(await authorize(user.id, workspaceId, "library:write"), input),
);

export const deleteMaterial = userAction(withId, async ({ workspaceId, id }, user) =>
  library.deleteMaterial(await authorize(user.id, workspaceId, "library:write"), id),
);

export const startGeneration = userAction(inWorkspace.extend(generateSchema.shape), async ({ workspaceId, ...input }, user) =>
  generate3DModel(await authorize(user.id, workspaceId, "library:write"), input),
);

export const pollGeneration = userAction(inWorkspace.extend({ jobId: z.string() }), async ({ workspaceId, jobId }, user) => {
  const result = await checkGeneration(await authorize(user.id, workspaceId, "library:write"), jobId);
  if (result.status === "SUCCEEDED") refresh();
  return result;
});
