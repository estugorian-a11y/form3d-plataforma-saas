import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { db, type ShareLink } from "@/db/client";
import { collectReferences } from "@/features/scene/document/references";
import { parseDocument, type SceneDocument } from "@/features/scene/document/schema";
import type { LengthUnit } from "@/features/scene/units";
import { env } from "@/lib/env";
import { AppError, notFound } from "@/lib/result";
import { assertCan, projectScope, type Actor } from "../authz";
import { hashPassword, randomToken, verifyPassword } from "../crypto";
import { rateLimit } from "../rate-limit";
import { recordActivity } from "./activity";
import { notifyWorkspace } from "./notifications";
import { getProject } from "./projects";

const DOMAIN = /^(\*\.)?([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$|^localhost(:\d{2,5})?$/;

const domains = z
  .array(z.string().trim().toLowerCase())
  .max(20, "Add up to 20 domains.")
  .transform((list) => [...new Set(list.map((d) => d.replace(/^https?:\/\//, "").replace(/\/.*$/, "")).filter(Boolean))])
  .refine((list) => list.every((d) => DOMAIN.test(d)), "Enter domains such as example.com or *.example.com.");

const settings = z.object({
  name: z.string().trim().max(80).default(""),
  allowMaterials: z.boolean().default(true),
  allowOptions: z.boolean().default(true),
  allowEmbed: z.boolean().default(false),
  allowedDomains: domains.default([]),
  expiresAt: z.coerce.date().nullable().default(null),
});

export const createShareSchema = settings.extend({
  access: z.enum(["PRIVATE", "PUBLIC"]),
  password: z.string().max(100).default(""),
});
/** Fields left out are kept. An empty password removes it. */
export const updateShareSchema = z.object({
  name: z.string().trim().max(80).optional(),
  allowMaterials: z.boolean().optional(),
  allowOptions: z.boolean().optional(),
  allowEmbed: z.boolean().optional(),
  allowedDomains: domains.optional(),
  expiresAt: z.coerce.date().nullable().optional(),
  password: z.string().max(100).optional(),
});

function assertEmbedAllowed(actor: Actor, access: ShareLink["access"], allowEmbed: boolean | undefined): void {
  if (!allowEmbed) return;
  if (access !== "PUBLIC") throw new AppError("VALIDATION", "Only public links can be embedded.");
  if (!actor.plan.limits.embeds) throw new AppError("LIMIT", "Website embeds are part of the Pro plan.");
}

const toSummary = ({ passwordHash, ...link }: ShareLink) => ({
  id: link.id,
  projectId: link.projectId,
  token: link.token,
  name: link.name,
  access: link.access,
  hasPassword: Boolean(passwordHash),
  allowMaterials: link.allowMaterials,
  allowOptions: link.allowOptions,
  allowEmbed: link.allowEmbed,
  allowedDomains: link.allowedDomains,
  expiresAt: link.expiresAt,
  createdAt: link.createdAt,
});

export type ShareSummary = ReturnType<typeof toSummary>;

export async function listShareLinks(actor: Actor, projectId: string): Promise<ShareSummary[]> {
  await getProject(actor, projectId);
  const links = await db.shareLink.findMany({ where: { projectId, revokedAt: null }, orderBy: { createdAt: "desc" } });
  return links.map(toSummary);
}

/** Every active link in the workspace, with how often it was opened. */
export async function listWorkspaceShares(actor: Actor) {
  const links = await db.shareLink.findMany({
    where: { workspaceId: actor.workspaceId, revokedAt: null, project: projectScope(actor) },
    orderBy: { createdAt: "desc" },
    take: 300,
    include: {
      project: { select: { id: true, name: true, status: true, thumbnailAssetId: true } },
      _count: { select: { events: { where: { type: "MODEL_VIEW" } } } },
    },
  });
  return links.map(({ project, _count, ...link }) => ({ ...toSummary(link), project, views: _count.events }));
}

export async function createShareLink(actor: Actor, projectId: string, input: z.output<typeof createShareSchema>): Promise<ShareSummary> {
  assertCan(actor, "share:manage");
  const project = await getProject(actor, projectId);
  assertEmbedAllowed(actor, input.access, input.allowEmbed);
  const { password, ...data } = input;
  const link = await db.shareLink.create({
    data: {
      ...data,
      workspaceId: actor.workspaceId,
      projectId,
      token: randomToken(18),
      passwordHash: password ? await hashPassword(password) : null,
      createdById: actor.userId,
    },
  });
  await db.analyticsEvent.create({ data: { workspaceId: actor.workspaceId, projectId, shareLinkId: link.id, type: "SHARE", label: input.access === "PUBLIC" ? "Public link" : "Private link" } });
  await recordActivity(actor, "share.created", project.name, projectId);
  await notifyWorkspace(actor, "shareCreated", { subject: `New link to ${project.name}`, body: [`A ${input.access.toLowerCase()} link to ${project.name} was created.`], projectId });
  return toSummary(link);
}

async function ownLink(actor: Actor, id: string) {
  assertCan(actor, "share:manage");
  const link = await db.shareLink.findFirst({ where: { id, revokedAt: null, project: projectScope(actor) }, include: { project: { select: { name: true } } } });
  if (!link) throw notFound("link");
  return link;
}

export async function updateShareLink(actor: Actor, id: string, input: z.output<typeof updateShareSchema>): Promise<ShareSummary> {
  const link = await ownLink(actor, id);
  assertEmbedAllowed(actor, link.access, input.allowEmbed);
  const { password, ...data } = input;
  return toSummary(
    await db.shareLink.update({
      where: { id },
      data: { ...data, ...(password === undefined ? {} : { passwordHash: password ? await hashPassword(password) : null }) },
    }),
  );
}

export async function revokeShareLink(actor: Actor, id: string): Promise<void> {
  const link = await ownLink(actor, id);
  await db.shareLink.update({ where: { id }, data: { revokedAt: new Date() } });
  await recordActivity(actor, "share.revoked", link.project.name, link.projectId);
}

// ───────────── Opening a link ─────────────

export const unlockCookie = (linkId: string) => `share_${linkId}`;

/** Tied to the current password, so changing it locks everyone out again. */
export const unlockProof = (link: { id: string; passwordHash: string | null }) =>
  createHmac("sha256", env().AUTH_SECRET).update(`share:${link.id}:${link.passwordHash}`).digest("base64url");

function isUnlocked(link: ShareLink, proof: string | undefined): boolean {
  if (!proof) return false;
  const [a, b] = [Buffer.from(proof), Buffer.from(unlockProof(link))];
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface Visitor {
  userId: string | null;
  proof: string | undefined;
}

export type OpenResult =
  | { state: "gone" | "sign-in" | "password" | "unpublished" }
  | { state: "open"; link: ShareLink; name: string; document: SceneDocument; unit: LengthUnit };

export const findActiveLink = async (token: string) => {
  const link = await db.shareLink.findUnique({ where: { token }, include: { project: true, workspace: { select: { defaultUnit: true } } } });
  if (!link || link.revokedAt || (link.expiresAt && link.expiresAt < new Date()) || link.project.archivedAt) return null;
  return link;
};

/** Decides what a visitor sees. Nothing about the project is returned unless the state is "open". */
export async function openShareLink(token: string, visitor: Visitor): Promise<OpenResult> {
  const found = await findActiveLink(token);
  if (!found) return { state: "gone" };
  const { project, workspace, ...link } = found;
  const unit = workspace.defaultUnit.toLowerCase() as LengthUnit;

  if (link.access === "PUBLIC") {
    if (link.passwordHash && !isUnlocked(link, visitor.proof)) return { state: "password" };
    const version = project.publishedVersionId ? await db.projectVersion.findUnique({ where: { id: project.publishedVersionId } }) : null;
    if (!version) return { state: "unpublished" };
    return { state: "open", link, name: project.name, document: parseDocument(version.document), unit };
  }

  if (!isUnlocked(link, visitor.proof)) {
    const member = visitor.userId
      ? await db.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId: link.workspaceId, userId: visitor.userId } } })
      : null;
    if (!member) return { state: link.passwordHash ? "password" : "sign-in" };
  }
  return { state: "open", link, name: project.name, document: parseDocument(project.document), unit };
}

export async function unlockShareLink(token: string, password: string, ip: string): Promise<{ id: string; proof: string }> {
  await rateLimit(`share:${token.slice(0, 40)}:${ip}`, 10, 600);
  const link = await findActiveLink(token);
  if (!link?.passwordHash || !(await verifyPassword(password, link.passwordHash))) throw new AppError("VALIDATION", "This password is not correct.");
  return { id: link.id, proof: unlockProof(link) };
}

export interface PublicVariant {
  id: string;
  name: string;
  state: SceneDocument;
}

export async function publicVariants(projectId: string): Promise<PublicVariant[]> {
  const rows = await db.configuration.findMany({ where: { projectId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, state: true } });
  return rows.map(({ id, name, state }) => ({ id, name, state: parseDocument(state) }));
}

/** A file is readable through a link only if the scene behind that link uses it. */
export async function openSharedAsset(token: string, assetId: string, visitor: Visitor) {
  const opened = await openShareLink(token, visitor);
  if (opened.state !== "open") throw notFound("file");
  const used = collectReferences(opened.document).assetIds.includes(assetId) || (await publicVariants(opened.link.projectId)).some((v) => collectReferences(v.state).assetIds.includes(assetId));
  const asset = used ? await db.asset.findFirst({ where: { id: assetId, workspaceId: opened.link.workspaceId, status: "READY" } }) : null;
  if (!asset) throw notFound("file");
  return asset;
}
