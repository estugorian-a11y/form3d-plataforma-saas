import "server-only";
import { z } from "zod";
import { db } from "@/db/client";
import { describeChanges } from "@/features/scene/document/describe";
import { collectReferences } from "@/features/scene/document/references";
import { parseDocument, type SceneDocument } from "@/features/scene/document/schema";
import { AppError, notFound } from "@/lib/result";
import { assertCan, type Actor } from "../authz";
import { recordActivity } from "./activity";
import { assertAssetsOwned, destroyAssetById, storeThumbnail, toJson } from "./assets";
import { getProject, workspaceUnit } from "./projects";

export const configurationName = z.string().trim().min(1, "Enter a name.").max(120, "Use up to 120 characters.");
export const createConfigurationSchema = z.object({ name: configurationName, state: z.unknown() });
export const updateConfigurationSchema = z.object({ name: configurationName.optional(), state: z.unknown().optional() });

export interface ConfigurationSummary {
  id: string;
  name: string;
  state: SceneDocument;
  thumbnailAssetId: string | null;
  updatedAt: Date;
  versions: number;
}

const include = { _count: { select: { versions: true } } } as const;

const toSummary = (row: { id: string; name: string; state: unknown; thumbnailAssetId: string | null; updatedAt: Date; _count: { versions: number } }): ConfigurationSummary => ({
  id: row.id,
  name: row.name,
  state: parseDocument(row.state),
  thumbnailAssetId: row.thumbnailAssetId,
  updatedAt: row.updatedAt,
  versions: row._count.versions,
});

async function editable(actor: Actor, projectId: string, id: string) {
  assertCan(actor, "project:edit");
  await getProject(actor, projectId);
  const configuration = await db.configuration.findFirst({ where: { id, projectId } });
  if (!configuration) throw notFound("configuration");
  return configuration;
}

async function validState(actor: Actor, input: unknown): Promise<SceneDocument> {
  const state = parseDocument(input);
  await assertAssetsOwned(actor.workspaceId, collectReferences(state).assetIds);
  return state;
}

export async function listConfigurations(actor: Actor, projectId: string): Promise<ConfigurationSummary[]> {
  await getProject(actor, projectId);
  const rows = await db.configuration.findMany({ where: { projectId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], include });
  return rows.map(toSummary);
}

export async function createConfiguration(actor: Actor, projectId: string, input: z.output<typeof createConfigurationSchema>) {
  assertCan(actor, "project:edit");
  const project = await getProject(actor, projectId);
  const state = await validState(actor, input.state);
  const count = await db.configuration.count({ where: { projectId } });
  if (count >= 200) throw new AppError("LIMIT", "A project can hold up to 200 configurations.");
  const row = await db.configuration.create({
    data: {
      projectId,
      name: input.name,
      state: toJson(state),
      position: count,
      createdById: actor.userId,
      versions: { create: { number: 1, state: toJson(state), changes: [], createdById: actor.userId } },
    },
    include,
  });
  await recordActivity(actor, "configuration.saved", `${input.name} in ${project.name}`, projectId);
  return toSummary(row);
}

export async function updateConfiguration(actor: Actor, projectId: string, id: string, input: z.output<typeof updateConfigurationSchema>) {
  const current = await editable(actor, projectId, id);
  if (input.state === undefined) {
    return toSummary(await db.configuration.update({ where: { id }, data: { name: input.name }, include }));
  }
  const state = await validState(actor, input.state);
  const changes = describeChanges(parseDocument(current.state), state, await workspaceUnit(actor.workspaceId));
  const last = await db.configurationVersion.aggregate({ where: { configurationId: id }, _max: { number: true } });
  const row = await db.configuration.update({
    where: { id },
    data: {
      name: input.name,
      state: toJson(state),
      versions: { create: { number: (last._max.number ?? 0) + 1, state: toJson(state), changes: changes.slice(0, 50), createdById: actor.userId } },
    },
    include,
  });
  await recordActivity(actor, "configuration.updated", row.name, projectId);
  return toSummary(row);
}

export async function duplicateConfiguration(actor: Actor, projectId: string, id: string) {
  const source = await editable(actor, projectId, id);
  return createConfiguration(actor, projectId, { name: `${source.name} copy`.slice(0, 120), state: source.state });
}

export async function deleteConfiguration(actor: Actor, projectId: string, id: string): Promise<void> {
  const configuration = await editable(actor, projectId, id);
  await db.configuration.delete({ where: { id } });
  await destroyAssetById(configuration.thumbnailAssetId);
}

export async function setConfigurationThumbnail(actor: Actor, projectId: string, id: string, bytes: Uint8Array): Promise<string> {
  const configuration = await editable(actor, projectId, id);
  const asset = await storeThumbnail(actor, bytes, `${configuration.name} thumbnail`);
  await db.configuration.update({ where: { id }, data: { thumbnailAssetId: asset.id } });
  await destroyAssetById(configuration.thumbnailAssetId);
  return asset.id;
}
