import "server-only";
import { db, type Prisma } from "@/db/client";
import { can } from "@/lib/permissions";
import type { Actor } from "../authz";

export type ActivityType =
  | "project.created"
  | "project.duplicated"
  | "project.published"
  | "project.unpublished"
  | "project.archived"
  | "project.restored"
  | "project.deleted"
  | "version.saved"
  | "version.restored"
  | "configuration.saved"
  | "configuration.updated"
  | "share.created"
  | "share.revoked"
  | "model.added"
  | "model.updated"
  | "member.invited"
  | "member.joined"
  | "member.removed";

/** `subject` is copied so that entries stay readable after the thing they mention is gone. */
export async function recordActivity(
  actor: Actor,
  type: ActivityType,
  subject: string,
  projectId?: string,
  tx: Prisma.TransactionClient = db,
): Promise<void> {
  await tx.activity.create({ data: { workspaceId: actor.workspaceId, userId: actor.userId, type, projectId, data: { subject } } });
}

export async function listActivity(actor: Actor, options: { take?: number; projectId?: string } = {}) {
  const rows = await db.activity.findMany({
    where: {
      workspaceId: actor.workspaceId,
      projectId: options.projectId,
      // Restricted projects must not surface through the feed.
      ...(can(actor.role, "project:read-all")
        ? {}
        : {
            OR: [
              { projectId: null },
              { project: { visibility: "WORKSPACE" } },
              { project: { ownerId: actor.userId } },
              { project: { members: { some: { userId: actor.userId ?? "" } } } },
            ],
          }),
    },
    orderBy: { createdAt: "desc" },
    take: options.take ?? 12,
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    type: row.type as ActivityType,
    subject: String((row.data as { subject?: string }).subject ?? ""),
    projectId: row.projectId,
    who: row.user ? (row.user.name ?? row.user.email) : "API",
    userId: row.userId,
    at: row.createdAt,
  }));
}

export type ActivityItem = Awaited<ReturnType<typeof listActivity>>[number];
