import "server-only";
import { z } from "zod";
import { db } from "@/db/client";
import { AppError } from "@/lib/result";
import { randomToken } from "../crypto";
import { slugify } from "@/utils/slug";
import { assertCan, effectivePlan, type Actor } from "../authz";
import { storage } from "../storage";
import type { SessionUser } from "../auth/session";

export const FOCUS_AREAS = ["Furniture", "Architecture", "Automotive", "Consumer products", "Industrial", "Fashion", "Electronics", "Other"] as const;
const workspaceName = z.string().trim().min(1, "Enter your company name.").max(80, "Use up to 80 characters.");

export const createWorkspaceSchema = z.object({
  name: workspaceName,
  industry: z.string().trim().max(80).default(""),
  focus: z.array(z.enum(FOCUS_AREAS)).max(FOCUS_AREAS.length).default([]),
});
export const updateWorkspaceSchema = z.object({ name: workspaceName, industry: z.string().trim().max(80), unit: z.enum(["mm", "cm", "m", "in", "ft"]) });

/** Names that would collide with, or be mistaken for, parts of the product. */
const RESERVED = new Set(["new", "api", "admin", "settings", "login", "signup", "help", "docs", "editor", "embed", "v", "w"]);

async function availableSlug(name: string): Promise<string> {
  const base = slugify(name) || "workspace";
  if (!RESERVED.has(base) && !(await db.workspace.findUnique({ where: { slug: base }, select: { id: true } }))) return base;
  return `${base}-${randomToken(4).toLowerCase().replace(/[^a-z0-9]/g, "")}`;
}

export async function createWorkspace(user: SessionUser, input: z.output<typeof createWorkspaceSchema>) {
  const owned = await db.workspaceMember.count({ where: { userId: user.id, role: "OWNER" } });
  if (owned >= 10) throw new AppError("LIMIT", "You can own up to 10 workspaces.");
  return db.workspace.create({
    data: {
      name: input.name,
      slug: await availableSlug(input.name),
      industry: input.industry,
      focus: input.focus,
      defaultUnit: user.unit.toUpperCase() as "CM",
      members: { create: { userId: user.id, role: "OWNER" } },
      subscription: { create: {} },
    },
  });
}

export async function listWorkspaces(userId: string) {
  const rows = await db.workspaceMember.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: { workspace: { include: { subscription: true } } },
  });
  return rows.map(({ role, workspace }) => ({ id: workspace.id, name: workspace.name, slug: workspace.slug, role, plan: effectivePlan(workspace.subscription).name }));
}

export type WorkspaceSummary = Awaited<ReturnType<typeof listWorkspaces>>[number];

export async function updateWorkspace(actor: Actor, input: z.output<typeof updateWorkspaceSchema>): Promise<void> {
  assertCan(actor, "workspace:update");
  await db.workspace.update({ where: { id: actor.workspaceId }, data: { name: input.name, industry: input.industry, defaultUnit: input.unit.toUpperCase() as "CM" } });
}

/** Deletes everything the workspace owns. The caller confirms by typing the name. */
export async function deleteWorkspace(actor: Actor, confirmation: string): Promise<void> {
  assertCan(actor, "workspace:delete");
  const workspace = await db.workspace.findUniqueOrThrow({ where: { id: actor.workspaceId }, include: { subscription: true } });
  if (confirmation.trim() !== workspace.name) throw new AppError("VALIDATION", "Type the workspace name exactly to confirm.");
  if (workspace.subscription?.stripeSubscriptionId && !workspace.subscription.cancelAtPeriodEnd) {
    throw new AppError("CONFLICT", "Cancel the subscription under Billing before deleting this workspace.");
  }
  const files = await db.asset.findMany({ where: { workspaceId: actor.workspaceId }, select: { storageKey: true } });
  await db.$transaction([
    // Model versions protect their files from deletion, so models go first.
    db.model.deleteMany({ where: { workspaceId: actor.workspaceId } }),
    db.workspace.delete({ where: { id: actor.workspaceId } }),
  ]);
  const results = await Promise.allSettled(files.map((file) => storage().remove(file.storageKey)));
  const failed = results.filter((result) => result.status === "rejected").length;
  if (failed) console.error(`${failed} stored files of a deleted workspace could not be removed`);
}
