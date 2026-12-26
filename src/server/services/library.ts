import "server-only";
import { z } from "zod";
import { db } from "@/db/client";
import { materialSpecSchema, type MaterialSpec } from "@/features/scene/materials/spec";
import { AppError, notFound } from "@/lib/result";
import { assertCan, type Actor } from "../authz";
import { recordActivity } from "./activity";
import { assertAssetsOwned, assetUsage, destroyAsset, destroyAssetById, storeThumbnail, toJson } from "./assets";

const name = z.string().trim().min(1, "Enter a name.").max(120, "Use up to 120 characters.");

export const modelStatsSchema = z.object({
  /** Bounding box in millimetres. */
  size: z.tuple([z.number().nonnegative(), z.number().nonnegative(), z.number().nonnegative()]),
  triangles: z.int().nonnegative(),
  parts: z.int().nonnegative(),
});
export type ModelStats = z.infer<typeof modelStatsSchema>;

export const createModelSchema = z.object({ name, assetId: z.string(), originalFormat: z.string().max(12), stats: modelStatsSchema });
export const addModelVersionSchema = z.object({ assetId: z.string(), note: z.string().trim().max(300).default(""), stats: modelStatsSchema });

const include = {
  versions: { orderBy: { number: "desc" }, include: { asset: { select: { id: true, size: true } } } },
  _count: { select: { projects: true } },
} as const;

export async function listModels(actor: Actor, search?: string) {
  const rows = await db.model.findMany({
    where: { workspaceId: actor.workspaceId, name: search ? { contains: search, mode: "insensitive" } : undefined },
    orderBy: { updatedAt: "desc" },
    take: 200,
    include,
  });
  return rows.map(toModel);
}

const toModel = (row: {
  id: string;
  name: string;
  source: "UPLOAD" | "GENERATED";
  originalFormat: string;
  thumbnailAssetId: string | null;
  updatedAt: Date;
  versions: { id: string; number: number; note: string; stats: unknown; createdAt: Date; asset: { id: string; size: number } }[];
  _count: { projects: number };
}) => ({
  id: row.id,
  name: row.name,
  source: row.source,
  originalFormat: row.originalFormat,
  thumbnailAssetId: row.thumbnailAssetId,
  updatedAt: row.updatedAt,
  projects: row._count.projects,
  versions: row.versions.map((v) => ({
    id: v.id,
    number: v.number,
    note: v.note,
    assetId: v.asset.id,
    bytes: v.asset.size,
    createdAt: v.createdAt,
    stats: modelStatsSchema.catch({ size: [1000, 1000, 1000], triangles: 0, parts: 0 }).parse(v.stats),
  })),
});

export type LibraryModel = ReturnType<typeof toModel>;

async function uploadedModel(actor: Actor, assetId: string) {
  const asset = await db.asset.findFirst({ where: { id: assetId, workspaceId: actor.workspaceId, kind: "MODEL", status: "READY" }, include: { modelVersions: true } });
  if (!asset || asset.modelVersions.length) throw new AppError("VALIDATION", "Finish uploading the file before adding it.");
  return asset;
}

export async function createModel(actor: Actor, input: z.output<typeof createModelSchema>, source: "UPLOAD" | "GENERATED" = "UPLOAD") {
  assertCan(actor, "library:write");
  await uploadedModel(actor, input.assetId);
  const model = await db.model.create({
    data: {
      workspaceId: actor.workspaceId,
      name: input.name,
      source,
      originalFormat: input.originalFormat,
      versions: { create: { number: 1, assetId: input.assetId, stats: input.stats, createdById: actor.userId } },
    },
    include,
  });
  await recordActivity(actor, "model.added", model.name);
  return toModel(model);
}

async function ownModel(actor: Actor, id: string) {
  assertCan(actor, "library:write");
  const model = await db.model.findFirst({ where: { id, workspaceId: actor.workspaceId }, include: { versions: { include: { asset: true } }, projects: { include: { project: { select: { name: true } } } } } });
  if (!model) throw notFound("model");
  return model;
}

/** Adds a file to an existing model. Projects stay on the version they use until someone updates them. */
export async function addModelVersion(actor: Actor, id: string, input: z.output<typeof addModelVersionSchema>) {
  const model = await ownModel(actor, id);
  await uploadedModel(actor, input.assetId);
  const number = Math.max(0, ...model.versions.map((v) => v.number)) + 1;
  const updated = await db.model.update({
    where: { id },
    data: { versions: { create: { number, assetId: input.assetId, note: input.note, stats: input.stats, createdById: actor.userId } } },
    include,
  });
  await recordActivity(actor, "model.updated", `${model.name}, version ${number}`);
  return toModel(updated);
}

export async function renameModel(actor: Actor, id: string, value: string): Promise<void> {
  await ownModel(actor, id);
  await db.model.update({ where: { id }, data: { name: value } });
}

export async function deleteModel(actor: Actor, id: string): Promise<void> {
  const model = await ownModel(actor, id);
  const used = new Set(model.projects.map(({ project }) => project.name));
  for (const version of model.versions) for (const project of await assetUsage(actor.workspaceId, version.assetId)) used.add(project);
  if (used.size) throw new AppError("CONFLICT", `This model is used in ${[...used].slice(0, 3).join(", ")}. Remove it there first.`);
  await db.model.delete({ where: { id } });
  await Promise.all(model.versions.map((version) => destroyAsset(version.asset)));
  await destroyAssetById(model.thumbnailAssetId);
}

export async function setModelThumbnail(actor: Actor, id: string, bytes: Uint8Array): Promise<string> {
  const model = await ownModel(actor, id);
  const asset = await storeThumbnail(actor, bytes, `${model.name} thumbnail`);
  await db.model.update({ where: { id }, data: { thumbnailAssetId: asset.id } });
  await destroyAssetById(model.thumbnailAssetId);
  return asset.id;
}

// ───────────── Materials ─────────────

export const saveMaterialSchema = z.object({ name, spec: materialSpecSchema });

export interface SavedMaterial {
  id: string;
  name: string;
  spec: MaterialSpec;
}

export async function listMaterials(actor: Actor): Promise<SavedMaterial[]> {
  const rows = await db.material.findMany({ where: { workspaceId: actor.workspaceId }, orderBy: { createdAt: "desc" }, take: 500 });
  return rows.map(({ id, name: label, spec }) => ({ id, name: label, spec: materialSpecSchema.parse(spec) }));
}

export async function saveMaterial(actor: Actor, input: z.output<typeof saveMaterialSchema>): Promise<SavedMaterial> {
  assertCan(actor, "library:write");
  await assertAssetsOwned(actor.workspaceId, [...new Set([input.spec.mapAssetId, input.spec.normalMapAssetId].filter((id) => id !== null))]);
  const spec = { ...input.spec, name: input.name.slice(0, 80) };
  const row = await db.material.create({ data: { workspaceId: actor.workspaceId, name: input.name, spec, createdById: actor.userId } });
  return { id: row.id, name: row.name, spec };
}

export async function deleteMaterial(actor: Actor, id: string): Promise<void> {
  assertCan(actor, "library:write");
  const { count } = await db.material.deleteMany({ where: { id, workspaceId: actor.workspaceId } });
  if (!count) throw notFound("material");
}
