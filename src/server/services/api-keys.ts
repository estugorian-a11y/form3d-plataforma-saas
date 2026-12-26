import "server-only";
import { z } from "zod";
import { db } from "@/db/client";
import { brand } from "@/lib/brand";
import { AppError, notFound } from "@/lib/result";
import { assertCan, effectivePlan, type Actor } from "../authz";
import { randomToken, sha256 } from "../crypto";
import { rateLimit } from "../rate-limit";

export const SCOPES = ["read", "write"] as const;
export type Scope = (typeof SCOPES)[number];
export const createApiKeySchema = z.object({ name: z.string().trim().min(1, "Enter a name.").max(80), access: z.enum(["read", "write"]) });

export async function listApiKeys(actor: Actor) {
  assertCan(actor, "api-keys:manage");
  return db.apiKey.findMany({
    where: { workspaceId: actor.workspaceId, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, prefix: true, scopes: true, lastUsedAt: true, createdAt: true },
  });
}

/** Returns the full key once. Only its hash is stored. */
export async function createApiKey(actor: Actor, input: z.output<typeof createApiKeySchema>): Promise<{ key: string }> {
  assertCan(actor, "api-keys:manage");
  if (!actor.plan.limits.api) throw new AppError("LIMIT", "API access is part of the Business plan.");
  if ((await db.apiKey.count({ where: { workspaceId: actor.workspaceId, revokedAt: null } })) >= 20) throw new AppError("LIMIT", "A workspace can have up to 20 active keys.");
  const key = `${brand.apiKeyPrefix}_${randomToken(30)}`;
  await db.apiKey.create({
    data: {
      workspaceId: actor.workspaceId,
      name: input.name,
      prefix: key.slice(0, 10),
      hash: sha256(key),
      scopes: input.access === "write" ? ["read", "write"] : ["read"],
      createdById: actor.userId,
    },
  });
  return { key };
}

export async function revokeApiKey(actor: Actor, id: string): Promise<void> {
  assertCan(actor, "api-keys:manage");
  const { count } = await db.apiKey.updateMany({ where: { id, workspaceId: actor.workspaceId, revokedAt: null }, data: { revokedAt: new Date() } });
  if (!count) throw notFound("key");
}

/** Identifies the workspace behind a bearer token and applies its limits. */
export async function authenticateApiKey(request: Request, scope: Scope): Promise<Actor> {
  const token = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) throw new AppError("UNAUTHENTICATED", "Send an API key as a bearer token in the Authorization header.");
  const key = await db.apiKey.findUnique({ where: { hash: sha256(token) }, include: { workspace: { include: { subscription: true } } } });
  if (!key || key.revokedAt) throw new AppError("UNAUTHENTICATED", "This API key is not valid.");
  if (!key.scopes.includes(scope)) throw new AppError("FORBIDDEN", "This API key can only read.");
  await rateLimit(`api:${key.id}`, 300, 60);
  const plan = effectivePlan(key.workspace.subscription);
  if (!plan.limits.api) throw new AppError("LIMIT", "API access is part of the Business plan.");
  if (!key.lastUsedAt || Date.now() - key.lastUsedAt.getTime() > 60_000) await db.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } });
  return { userId: null, workspaceId: key.workspaceId, role: scope === "write" ? "EDITOR" : "VIEWER", plan };
}
