import { db } from "@/db/client";
import type { Role } from "@/lib/permissions";
import { PLANS, type PlanId } from "@/lib/plans";
import type { SessionUser } from "@/server/auth/session";
import type { Actor } from "@/server/authz";
import { createDocument, createTemplateObject } from "@/features/scene/document/create";
import { createProject } from "@/server/services/projects";
import { beginUpload, completeUpload, receiveUpload } from "@/server/services/assets";

let counter = 0;

export async function makeUser(name = "Ada"): Promise<SessionUser> {
  const email = `user${++counter}@example.com`;
  const user = await db.user.create({ data: { name, email } });
  return { id: user.id, sessionId: "none", name, email, emailVerified: false, hasPassword: false, theme: "system", unit: "cm" };
}

export async function makeWorkspace(plan: PlanId = "BUSINESS"): Promise<{ owner: Actor; user: SessionUser; workspaceId: string }> {
  const user = await makeUser();
  const workspace = await db.workspace.create({
    data: { name: `Studio ${++counter}`, slug: `studio-${counter}`, members: { create: { userId: user.id, role: "OWNER" } }, subscription: { create: { plan } } },
  });
  return { user, workspaceId: workspace.id, owner: { userId: user.id, workspaceId: workspace.id, role: "OWNER", plan: PLANS[plan] } };
}

export async function addMember(owner: Actor, role: Role): Promise<Actor> {
  const user = await makeUser(role);
  await db.workspaceMember.create({ data: { workspaceId: owner.workspaceId, userId: user.id, role } });
  return { ...owner, userId: user.id, role };
}

export const sofaDocument = () => createDocument([createTemplateObject("sofa")]);

export const makeProject = (actor: Actor, name = "Lounge") => createProject(actor, { name, description: "", document: sofaDocument() });

/** Smallest valid GLB: a header and a manifest with one mesh. */
export function glb(manifest: object = {}): Uint8Array {
  const json = JSON.stringify({ asset: { version: "2.0" }, meshes: [{ primitives: [] }], ...manifest });
  const padded = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4, " "));
  const bytes = new Uint8Array(20 + padded.byteLength);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, bytes.byteLength, true);
  view.setUint32(12, padded.byteLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  bytes.set(padded, 20);
  return bytes;
}

export const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);

export async function upload(actor: Actor, bytes: Uint8Array, kind: "MODEL" | "TEXTURE" = "MODEL") {
  const { assetId } = await beginUpload(
    actor,
    kind === "MODEL" ? { kind, name: "part.glb", mimeType: "model/gltf-binary", size: bytes.byteLength } : { kind, name: "weave.png", mimeType: "image/png", size: bytes.byteLength },
  );
  await receiveUpload(actor, assetId, new Blob([bytes as BlobPart]).stream());
  return completeUpload(actor, assetId);
}
