import "server-only";
import { z } from "zod";
import { db } from "@/db/client";
import { brand } from "@/lib/brand";
import { appUrl } from "@/lib/env";
import { canManageRole, ROLE_INFO, ROLES } from "@/lib/permissions";
import { AppError, notFound } from "@/lib/result";
import { assertCan, effectivePlan, type Actor } from "../authz";
import type { SessionUser } from "../auth/session";
import { randomToken, sha256 } from "../crypto";
import { sendMail } from "../mail";
import { rateLimit } from "../rate-limit";
import { recordActivity } from "./activity";
import { notifyWorkspace } from "./notifications";

const INVITATION_DAYS = 7;
const assignable = z.enum(["ADMIN", "EDITOR", "VIEWER"]);
export const inviteSchema = z.object({ email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")), role: assignable });
export const changeRoleSchema = z.object({ memberId: z.string(), role: assignable });

export async function listMembers(actor: Actor) {
  const rows = await db.workspaceMember.findMany({
    where: { workspaceId: actor.workspaceId },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: "asc" },
  });
  return rows
    .map(({ id, role, createdAt, user }) => ({ id, role, createdAt, userId: user.id, name: user.name ?? user.email, email: user.email }))
    .sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
}

export type Member = Awaited<ReturnType<typeof listMembers>>[number];

export async function listInvitations(actor: Actor) {
  if (!canManageRole(actor.role, "VIEWER")) return [];
  return db.teamInvitation.findMany({
    where: { workspaceId: actor.workspaceId, acceptedAt: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
  });
}

async function assertSeat(actor: Actor): Promise<void> {
  const [members, invitations] = await Promise.all([
    db.workspaceMember.count({ where: { workspaceId: actor.workspaceId } }),
    db.teamInvitation.count({ where: { workspaceId: actor.workspaceId, acceptedAt: null, expiresAt: { gt: new Date() } } }),
  ]);
  if (members + invitations >= actor.plan.limits.members) {
    throw new AppError("LIMIT", `The ${actor.plan.name} plan includes ${actor.plan.limits.members} members, counting pending invitations.`);
  }
}

/** Creates or renews an invitation. The link is returned once, so an admin can pass it on when email is not set up. */
export async function inviteMember(actor: Actor, input: z.output<typeof inviteSchema>): Promise<{ url: string; emailed: boolean }> {
  assertCan(actor, "members:manage");
  if (!canManageRole(actor.role, input.role)) throw new AppError("FORBIDDEN", "Only the owner can invite admins.");
  await rateLimit(`invite:${actor.workspaceId}`, 50, 3600);
  if (await db.workspaceMember.count({ where: { workspaceId: actor.workspaceId, user: { email: input.email } } })) {
    throw new AppError("CONFLICT", "This person is already a member.", { email: "Already a member." });
  }
  const existing = await db.teamInvitation.findUnique({ where: { workspaceId_email: { workspaceId: actor.workspaceId, email: input.email } } });
  if (!existing || existing.acceptedAt || existing.expiresAt < new Date()) await assertSeat(actor);

  const token = randomToken();
  const data = { role: input.role, tokenHash: sha256(token), invitedById: actor.userId, acceptedAt: null, expiresAt: new Date(Date.now() + INVITATION_DAYS * 86_400_000) };
  await db.teamInvitation.upsert({
    where: { workspaceId_email: { workspaceId: actor.workspaceId, email: input.email } },
    create: { ...data, workspaceId: actor.workspaceId, email: input.email },
    update: data,
  });
  const workspace = await db.workspace.findUniqueOrThrow({ where: { id: actor.workspaceId }, select: { name: true } });
  const url = appUrl(`/invite/${token}`);
  const emailed = await sendMail({
    to: input.email,
    subject: `Join ${workspace.name} on ${brand.name}`,
    body: [`You have been invited to ${workspace.name} as ${ROLE_INFO[input.role].label.toLowerCase()}.`, `The invitation is valid for ${INVITATION_DAYS} days.`],
    action: { label: "Accept invitation", url },
  });
  await recordActivity(actor, "member.invited", input.email);
  return { url, emailed };
}

export async function revokeInvitation(actor: Actor, id: string): Promise<void> {
  assertCan(actor, "members:manage");
  const { count } = await db.teamInvitation.deleteMany({ where: { id, workspaceId: actor.workspaceId, acceptedAt: null } });
  if (!count) throw notFound("invitation");
}

export async function findInvitation(token: string) {
  const invitation = await db.teamInvitation.findUnique({
    where: { tokenHash: sha256(token) },
    include: { workspace: { select: { id: true, name: true, slug: true } }, invitedBy: { select: { name: true, email: true } } },
  });
  return invitation && !invitation.acceptedAt && invitation.expiresAt > new Date() ? invitation : null;
}

/** The link alone is not enough: the account must have the address it was sent to. */
export async function acceptInvitation(user: SessionUser, token: string): Promise<{ slug: string }> {
  const invitation = await findInvitation(token);
  if (!invitation) throw new AppError("NOT_FOUND", "This invitation has expired or was withdrawn. Ask for a new one.");
  if (invitation.email !== user.email) throw new AppError("FORBIDDEN", `This invitation was sent to ${invitation.email}. Sign in with that address to accept it.`);
  const { workspace } = invitation;
  const subscription = await db.subscription.findUnique({ where: { workspaceId: workspace.id } });
  const plan = effectivePlan(subscription);
  await db.$transaction(async (tx) => {
    // Lock the workspace so that simultaneous acceptances cannot exceed the seats of the plan.
    await tx.$queryRaw`SELECT 1 FROM "Workspace" WHERE "id" = ${workspace.id} FOR UPDATE`;
    if ((await tx.workspaceMember.count({ where: { workspaceId: workspace.id } })) >= plan.limits.members) {
      throw new AppError("LIMIT", "This workspace has no free seats. Ask an admin to make room.");
    }
    await tx.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: user.id } },
      create: { workspaceId: workspace.id, userId: user.id, role: invitation.role },
      update: {},
    });
    await tx.teamInvitation.update({ where: { id: invitation.id }, data: { acceptedAt: new Date() } });
    // Holding a link sent to this address proves that it belongs to the user.
    if (!user.emailVerified) await tx.user.update({ where: { id: user.id }, data: { emailVerified: new Date() } });
  });
  const actor: Actor = { userId: user.id, workspaceId: workspace.id, role: invitation.role, plan };
  await recordActivity(actor, "member.joined", user.name);
  await notifyWorkspace(actor, "memberJoined", { subject: `${user.name} joined ${workspace.name}`, body: [`${user.name} (${user.email}) accepted an invitation as ${ROLE_INFO[invitation.role].label.toLowerCase()}.`] });
  return { slug: workspace.slug };
}

async function manageable(actor: Actor, memberId: string) {
  assertCan(actor, "members:manage");
  const member = await db.workspaceMember.findFirst({ where: { id: memberId, workspaceId: actor.workspaceId }, include: { user: true } });
  if (!member) throw notFound("member");
  if (!canManageRole(actor.role, member.role)) throw new AppError("FORBIDDEN", "You cannot change someone with the same or a higher role.");
  return member;
}

export async function changeRole(actor: Actor, input: z.output<typeof changeRoleSchema>): Promise<void> {
  const member = await manageable(actor, input.memberId);
  if (!canManageRole(actor.role, input.role)) throw new AppError("FORBIDDEN", "Only the owner can appoint admins.");
  await db.workspaceMember.update({ where: { id: member.id }, data: { role: input.role } });
}

async function detach(workspaceId: string, member: { id: string; userId: string }): Promise<void> {
  await db.$transaction([
    db.projectMember.deleteMany({ where: { userId: member.userId, project: { workspaceId } } }),
    db.workspaceMember.delete({ where: { id: member.id } }),
  ]);
}

export async function removeMember(actor: Actor, memberId: string): Promise<void> {
  const member = await manageable(actor, memberId);
  await detach(actor.workspaceId, member);
  await recordActivity(actor, "member.removed", member.user.name ?? member.user.email);
}

export async function leaveWorkspace(actor: Actor): Promise<void> {
  if (actor.role === "OWNER") throw new AppError("CONFLICT", "Transfer ownership or delete the workspace before leaving.");
  const member = await db.workspaceMember.findUniqueOrThrow({ where: { workspaceId_userId: { workspaceId: actor.workspaceId, userId: actor.userId! } } });
  await detach(actor.workspaceId, member);
}

export async function transferOwnership(actor: Actor, memberId: string): Promise<void> {
  if (actor.role !== "OWNER") throw new AppError("FORBIDDEN", "Only the owner can transfer the workspace.");
  const target = await db.workspaceMember.findFirst({ where: { id: memberId, workspaceId: actor.workspaceId } });
  if (!target || target.userId === actor.userId) throw notFound("member");
  await db.$transaction([
    db.workspaceMember.update({ where: { workspaceId_userId: { workspaceId: actor.workspaceId, userId: actor.userId! } }, data: { role: "ADMIN" } }),
    db.workspaceMember.update({ where: { id: target.id }, data: { role: "OWNER" } }),
  ]);
}
