import "server-only";
import { cache } from "react";
import { db, type Prisma } from "@/db/client";
import { env } from "@/lib/env";
import { can, type Permission, type Role } from "@/lib/permissions";
import { ACTIVE_STATUSES, PLANS, type Plan, type PlanId } from "@/lib/plans";
import { AppError, notFound } from "@/lib/result";

/** Who is acting, where, and with what rights. Built on the server and passed to every service. */
export interface Actor {
  /** Null when the request comes from an API key. */
  userId: string | null;
  workspaceId: string;
  role: Role;
  plan: Plan;
}

export function effectivePlan(subscription: { plan: PlanId; status: string } | null | undefined): Plan {
  if (subscription && subscription.plan !== "FREE" && ACTIVE_STATUSES.includes(subscription.status)) return PLANS[subscription.plan];
  return PLANS[env().DEFAULT_PLAN];
}

const load = cache(async (userId: string, where: { id: string } | { slug: string }) =>
  db.workspaceMember.findFirst({
    where: { userId, workspace: where },
    include: { workspace: { include: { subscription: true } } },
  }),
);

/** Non-members get the same answer as for a workspace that does not exist. */
export const getMembership = cache(async (userId: string, slug: string) => {
  const membership = await load(userId, { slug });
  if (!membership) return null;
  const { workspace, role } = membership;
  const actor: Actor = { userId, workspaceId: workspace.id, role, plan: effectivePlan(workspace.subscription) };
  return { actor, workspace };
});

export async function authorize(userId: string, workspaceId: string, permission: Permission): Promise<Actor> {
  const membership = await load(userId, { id: workspaceId });
  if (!membership) throw notFound("workspace");
  const actor: Actor = { userId, workspaceId, role: membership.role, plan: effectivePlan(membership.workspace.subscription) };
  assertCan(actor, permission);
  return actor;
}

export function assertCan(actor: Actor, permission: Permission): void {
  if (!can(actor.role, permission)) throw new AppError("FORBIDDEN", "Your role does not allow this. Ask a workspace admin for access.");
}

/** Restricts a query to the projects an actor may see. Every project read goes through this filter. */
export function projectScope(actor: Actor): Prisma.ProjectWhereInput {
  if (can(actor.role, "project:read-all") || actor.userId === null) return { workspaceId: actor.workspaceId };
  return {
    workspaceId: actor.workspaceId,
    OR: [{ visibility: "WORKSPACE" }, { ownerId: actor.userId }, { members: { some: { userId: actor.userId } } }],
  };
}

/** Finds a project by id for a user who may belong to any workspace, and checks the permission there. */
export async function authorizeProject(userId: string, projectId: string, permission: Permission): Promise<Actor> {
  const project = await db.project.findUnique({ where: { id: projectId }, select: { workspaceId: true } });
  if (!project) throw notFound("project");
  let actor: Actor;
  try {
    actor = await authorize(userId, project.workspaceId, permission);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") throw notFound("project");
    throw error;
  }
  await assertProject(actor, projectId);
  return actor;
}

export async function assertProject(actor: Actor, projectId: string): Promise<void> {
  const visible = await db.project.count({ where: { AND: [{ id: projectId }, projectScope(actor)] } });
  if (!visible) throw notFound("project");
}
