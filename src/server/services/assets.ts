import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db, Prisma, type AssetKind } from "@/db/client";
import { AppError, notFound } from "@/lib/result";
import { formatBytes } from "@/utils/format";
import { assertCan, type Actor } from "../authz";
import { storage } from "../storage";
import { detectImage, GLB_TYPE, IMAGE_TYPES, validateGlb } from "../storage/validate";

const MB = 1024 ** 2;
export const MAX_TEXTURE = 20 * MB;

export const beginUploadSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("MODEL"), name: z.string().trim().min(1).max(160), mimeType: z.literal(GLB_TYPE), size: z.int().positive() }),
  z.object({ kind: z.literal("TEXTURE"), name: z.string().trim().min(1).max(160), mimeType: z.enum(IMAGE_TYPES), size: z.int().positive().max(MAX_TEXTURE, "Images can be up to 20 MB.") }),
]);

export async function storageUsed(workspaceId: string): Promise<number> {
  const { _sum } = await db.asset.aggregate({ where: { workspaceId }, _sum: { size: true } });
  return _sum.size ?? 0;
}

async function assertCapacity(actor: Actor, size: number): Promise<void> {
  const { storage: quota } = actor.plan.limits;
  const used = await storageUsed(actor.workspaceId);
  if (used + size > quota) {
    throw new AppError("LIMIT", `This needs ${formatBytes(size)} and your ${actor.plan.name} plan has ${formatBytes(Math.max(0, quota - used))} left.`);
  }
}

/** Step 1 of an upload: reserves space and says where to send the bytes. */
export async function beginUpload(actor: Actor, input: z.output<typeof beginUploadSchema>) {
  assertCan(actor, "library:write");
  const { uploadSize } = actor.plan.limits;
  if (input.size > uploadSize) throw new AppError("LIMIT", `Files can be up to ${formatBytes(uploadSize)} on the ${actor.plan.name} plan.`);
  const { maxFileSize } = storage();
  if (maxFileSize && input.size > maxFileSize) throw new AppError("LIMIT", `This installation accepts files up to ${formatBytes(maxFileSize)}.`);
  await discardAbandoned(actor.workspaceId);
  await assertCapacity(actor, input.size);
  const asset = await db.asset.create({
    data: {
      workspaceId: actor.workspaceId,
      uploadedById: actor.userId,
      kind: input.kind,
      name: input.name,
      mimeType: input.mimeType,
      size: input.size,
      storageKey: `${actor.workspaceId}/${randomUUID()}`,
    },
  });
  const target = await storage().createUpload(asset.storageKey, input);
  return { assetId: asset.id, upload: target ?? { url: `/api/uploads/${asset.id}`, headers: { "content-type": input.mimeType } } };
}

async function discardAbandoned(workspaceId: string): Promise<void> {
  const stale = await db.asset.findMany({
    where: { workspaceId, status: "PENDING", createdAt: { lt: new Date(Date.now() - 86_400_000) } },
    take: 50,
  });
  await Promise.all(stale.map((asset) => destroyAsset(asset)));
}

async function pendingAsset(actor: Actor, assetId: string) {
  assertCan(actor, "library:write");
  const asset = await db.asset.findFirst({ where: { id: assetId, workspaceId: actor.workspaceId, status: "PENDING" } });
  if (!asset) throw new AppError("NOT_FOUND", "This upload has expired. Start it again.");
  return asset;
}

/** Step 2 with the local driver, where bytes pass through our own route. */
export async function receiveUpload(actor: Actor, assetId: string, body: ReadableStream<Uint8Array>): Promise<void> {
  const asset = await pendingAsset(actor, assetId);
  await storage().write(asset.storageKey, body, { mimeType: asset.mimeType, maxBytes: asset.size });
}

/** Step 3: checks what actually arrived before anything can use it. */
export async function completeUpload(actor: Actor, assetId: string) {
  const asset = await pendingAsset(actor, assetId);
  const driver = storage();
  try {
    const size = await driver.size(asset.storageKey);
    if (size === null) throw new AppError("VALIDATION", "The file did not arrive. Check your connection and try again.");
    if (size !== asset.size) throw new AppError("VALIDATION", "The file arrived incomplete. Try uploading it again.");
    if (asset.kind === "MODEL") {
      await validateGlb(driver, asset.storageKey, size);
    } else if (detectImage(await driver.readRange(asset.storageKey, 0, 16)) !== asset.mimeType) {
      throw new AppError("VALIDATION", "Use a PNG, JPEG or WebP image.");
    }
  } catch (error) {
    if (error instanceof AppError) await destroyAsset(asset);
    throw error;
  }
  return db.asset.update({ where: { id: asset.id }, data: { status: "READY" } });
}

/** Stores a small image rendered by the client, such as a project thumbnail. */
export async function storeThumbnail(actor: Actor, bytes: Uint8Array, name: string) {
  const mimeType = detectImage(bytes);
  if (!mimeType) throw new AppError("VALIDATION", "Use a PNG, JPEG or WebP image.");
  await assertCapacity(actor, bytes.byteLength);
  const storageKey = `${actor.workspaceId}/${randomUUID()}`;
  await storage().write(storageKey, bytes, { mimeType, maxBytes: bytes.byteLength });
  return db.asset.create({
    data: { workspaceId: actor.workspaceId, uploadedById: actor.userId, kind: "THUMBNAIL", status: "READY", name, mimeType, size: bytes.byteLength, storageKey },
  });
}

/** Removes the record first: a leftover file is harmless, a record without a file is not. */
export async function destroyAsset(asset: { id: string; storageKey: string }): Promise<void> {
  await db.asset.deleteMany({ where: { id: asset.id } });
  await storage()
    .remove(asset.storageKey)
    .catch((error: unknown) => console.error("Stored file could not be removed", asset.id, error));
}

export async function destroyAssetById(id: string | null | undefined): Promise<void> {
  if (!id) return;
  const asset = await db.asset.findUnique({ where: { id } });
  if (asset) await destroyAsset(asset);
}

/** Names of projects whose draft, published version or configurations use a file. */
export async function assetUsage(workspaceId: string, assetId: string): Promise<string[]> {
  const pattern = `%"${assetId}"%`;
  const rows = await db.$queryRaw<{ name: string }[]>`
    SELECT DISTINCT p."name" FROM "Project" p
    LEFT JOIN "ProjectVersion" v ON v."id" = p."publishedVersionId"
    LEFT JOIN "Configuration" c ON c."projectId" = p."id"
    WHERE p."workspaceId" = ${workspaceId}
      AND (p."document"::text LIKE ${pattern} OR v."document"::text LIKE ${pattern} OR c."state"::text LIKE ${pattern})
    LIMIT 20`;
  return rows.map((row) => row.name);
}

export async function listAssets(actor: Actor, filter: { kind?: Exclude<AssetKind, "THUMBNAIL">; search?: string } = {}) {
  return db.asset.findMany({
    where: {
      workspaceId: actor.workspaceId,
      status: "READY",
      kind: filter.kind ?? { not: "THUMBNAIL" },
      name: filter.search ? { contains: filter.search, mode: "insensitive" } : undefined,
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, name: true, kind: true, mimeType: true, size: true, createdAt: true, modelVersions: { select: { number: true, model: { select: { id: true, name: true } } } } },
  });
}

export async function deleteTexture(actor: Actor, assetId: string): Promise<void> {
  assertCan(actor, "library:write");
  const asset = await db.asset.findFirst({ where: { id: assetId, workspaceId: actor.workspaceId, kind: "TEXTURE" } });
  if (!asset) throw notFound("file");
  const projects = await assetUsage(actor.workspaceId, assetId);
  if (projects.length) throw new AppError("CONFLICT", `This image is used in ${projects.slice(0, 3).join(", ")}. Remove it there first.`);
  await destroyAsset(asset);
}

/** Rejects documents that point at files from elsewhere, which would otherwise expose them through a share link. */
export async function assertAssetsOwned(workspaceId: string, assetIds: string[]): Promise<void> {
  if (!assetIds.length) return;
  const owned = await db.asset.count({ where: { id: { in: assetIds }, workspaceId, status: "READY" } });
  if (owned !== assetIds.length) throw new AppError("VALIDATION", "This project uses a file that is no longer in the workspace.");
}

/** Streams a file, or redirects to storage when it can serve it directly. */
export async function serveAsset(asset: { storageKey: string; mimeType: string; name: string; size: number }, options: { download?: boolean; cache: string }): Promise<Response> {
  const driver = storage();
  const direct = options.download ? null : await driver.signedUrl(asset.storageKey);
  if (direct) return new Response(null, { status: 302, headers: { location: direct, "cache-control": "private, max-age=1800" } });
  const headers: Record<string, string> = {
    "content-type": asset.mimeType,
    "content-length": String(asset.size),
    "cache-control": options.cache,
    "content-security-policy": "default-src 'none'; sandbox",
    "x-content-type-options": "nosniff",
  };
  if (options.download) headers["content-disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(asset.name)}`;
  return new Response(await driver.read(asset.storageKey), { headers });
}

export const toJson = (value: unknown) => value as Prisma.InputJsonValue;
