import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import Stripe from "stripe";
import { db } from "@/db/client";
import { effectivePlan } from "@/server/authz";
import { readWebhook, storeSubscription } from "@/server/billing";
import { hashPassword, verifyPassword } from "@/server/crypto";
import { checkGeneration, generate3DModel } from "@/server/generation";
import { rateLimit } from "@/server/rate-limit";
import * as account from "@/server/services/account";
import { authenticateApiKey, createApiKey, revokeApiKey } from "@/server/services/api-keys";
import { beginUpload, completeUpload, deleteTexture, receiveUpload } from "@/server/services/assets";
import { addModelVersion, createModel, deleteModel, listModels } from "@/server/services/library";
import { acceptInvitation, changeRole, inviteMember, listMembers, removeMember, transferOwnership } from "@/server/services/members";
import { createWorkspace, deleteWorkspace } from "@/server/services/workspaces";
import { addMember, glb, makeProject, makeUser, makeWorkspace, PNG, upload } from "./factories";

const bearer = (key: string) => new Request("http://x", { headers: { authorization: `Bearer ${key}` } });
const stats = { size: [1000, 500, 400] as [number, number, number], triangles: 12, parts: 1 };

describe("accounts", () => {
  it("hashes passwords with a salt and verifies them", async () => {
    const [a, b] = await Promise.all([hashPassword("correct horse"), hashPassword("correct horse")]);
    expect(a).not.toBe(b);
    expect(await verifyPassword("correct horse", a)).toBe(true);
    expect(await verifyPassword("wrong", a)).toBe(false);
    expect(await verifyPassword("anything", null)).toBe(false);
  });

  it("registers once per address, whatever the case", async () => {
    const input = account.signUpSchema.parse({ name: "Ada", email: " Ada@Example.com ", password: "long enough password" });
    expect((await account.signUp(input, "ip")).email).toBe("ada@example.com");
    await expect(account.signUp(input, "ip")).rejects.toMatchObject({ code: "CONFLICT" });
    expect(() => account.signUpSchema.parse({ ...input, password: "short" })).toThrow();
  });

  it("changes a password with the emailed link, once, and signs out every device", async () => {
    const user = await makeUser();
    await db.session.create({ data: { userId: user.id, sessionToken: "s", expires: new Date(Date.now() + 1e6) } });
    await account.requestPasswordReset(user.email, "ip");
    // Without a mail service, development messages are written to disk.
    const outbox = path.join(process.env.STORAGE_LOCAL_DIR!, "outbox");
    const mail = (await readdir(outbox)).find((file) => file.includes(user.email))!;
    const token = /token=([\w-]+)/.exec(await readFile(path.join(outbox, mail), "utf8"))![1]!;
    await account.resetPassword({ token, password: "a brand new password" });
    const { passwordHash } = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(await verifyPassword("a brand new password", passwordHash)).toBe(true);
    expect(await db.session.count()).toBe(0);
    await expect(account.resetPassword({ token, password: "another password" })).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("does not accept the stored hash as a reset link, or reveal who has an account", async () => {
    const user = await makeUser();
    await db.session.create({ data: { userId: user.id, sessionToken: "s", expires: new Date(Date.now() + 1e6) } });
    await account.requestPasswordReset(user.email, "ip");
    await expect(account.requestPasswordReset("nobody@example.com", "ip")).resolves.toBeUndefined();
    const stored = await db.verificationToken.findFirstOrThrow();
    // Only the hash is stored, so the database alone is not enough to reset a password.
    await expect(account.resetPassword({ token: stored.token, password: "a brand new password" })).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await db.session.count()).toBe(1);
  });
});

describe("rate limits", () => {
  it("count concurrent hits exactly and reset after the window", async () => {
    const hits = await Promise.allSettled(Array.from({ length: 12 }, () => rateLimit("k", 5, 60)));
    expect(hits.filter((h) => h.status === "fulfilled")).toHaveLength(5);
    await db.rateLimit.update({ where: { key: "k" }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(rateLimit("k", 5, 60)).resolves.toBeUndefined();
  });
});

describe("team", () => {
  it("invites by address and only lets that address accept", async () => {
    const { owner } = await makeWorkspace();
    const [guest, stranger] = [await makeUser("Guest"), await makeUser("Stranger")];
    const { url, emailed } = await inviteMember(owner, { email: guest.email, role: "EDITOR" });
    expect(emailed).toBe(false);
    const token = url.split("/").at(-1)!;
    await expect(acceptInvitation(stranger, token)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await acceptInvitation(guest, token);
    await expect(acceptInvitation(guest, token)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await listMembers(owner)).map((m) => m.role)).toEqual(["OWNER", "EDITOR"]);
  });

  it("counts pending invitations against the plan's seats", async () => {
    const { owner } = await makeWorkspace("FREE");
    await inviteMember(owner, { email: "one@example.com", role: "VIEWER" });
    await expect(inviteMember(owner, { email: "two@example.com", role: "VIEWER" })).rejects.toMatchObject({ code: "LIMIT" });
    await expect(inviteMember(owner, { email: "one@example.com", role: "EDITOR" })).resolves.toBeTruthy();
  });

  it("prevents raising privileges", async () => {
    const { owner } = await makeWorkspace();
    const [admin, editor] = [await addMember(owner, "ADMIN"), await addMember(owner, "EDITOR")];
    const members = await listMembers(owner);
    const idOf = (role: string) => members.find((m) => m.role === role)!.id;
    await expect(changeRole(editor, { memberId: idOf("EDITOR"), role: "ADMIN" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(changeRole(admin, { memberId: idOf("EDITOR"), role: "ADMIN" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(removeMember(admin, idOf("OWNER"))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(inviteMember(admin, { email: "x@example.com", role: "ADMIN" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(transferOwnership(admin, idOf("EDITOR"))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await transferOwnership(owner, idOf("ADMIN"));
    expect((await listMembers(owner)).filter((m) => m.role === "OWNER").map((m) => m.userId)).toEqual([admin.userId]);
  });
});

describe("API keys", () => {
  it("authenticate by hash, respect scope, and stop when revoked", async () => {
    const { owner } = await makeWorkspace();
    const { key } = await createApiKey(owner, { name: "Site", access: "read" });
    const stored = await db.apiKey.findFirstOrThrow();
    expect(JSON.stringify(stored)).not.toContain(key);
    expect(await authenticateApiKey(bearer(key), "read")).toMatchObject({ workspaceId: owner.workspaceId, role: "VIEWER", userId: null });
    await expect(authenticateApiKey(bearer(key), "write")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(authenticateApiKey(bearer("f3d_nope"), "read")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect((await db.apiKey.findFirstOrThrow()).lastUsedAt).not.toBeNull();
    await revokeApiKey(owner, stored.id);
    await expect(authenticateApiKey(bearer(key), "read")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("are for admins on plans with API access", async () => {
    const pro = await makeWorkspace("PRO");
    await expect(createApiKey(pro.owner, { name: "x", access: "read" })).rejects.toMatchObject({ code: "LIMIT" });
    const { owner } = await makeWorkspace();
    await expect(createApiKey(await addMember(owner, "EDITOR"), { name: "x", access: "read" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("uploads", () => {
  it("accept a valid GLB and version it", async () => {
    const { owner } = await makeWorkspace();
    const first = await upload(owner, glb());
    const model = await createModel(owner, { name: "Bracket", assetId: first.id, originalFormat: "glb", stats });
    const second = await upload(owner, glb({ nodes: [] }));
    const updated = await addModelVersion(owner, model.id, { assetId: second.id, note: "Lighter", stats });
    expect(updated.versions.map((v) => v.number)).toEqual([2, 1]);
    await expect(createModel(owner, { name: "Again", assetId: first.id, originalFormat: "glb", stats })).rejects.toMatchObject({ code: "VALIDATION" });
    await deleteModel(owner, model.id);
    expect(await listModels(owner)).toEqual([]);
    expect(await db.asset.count()).toBe(0);
  });

  it.each([
    ["a renamed file", new TextEncoder().encode("<svg onload=alert(1)>".padEnd(64))],
    ["a truncated file", (() => { const bytes = glb(); return bytes.subarray(0, bytes.length - 4); })()],
    ["external references", glb({ images: [{ uri: "https://example.com/track.png" }] })],
    ["unsupported requirements", glb({ extensionsRequired: ["VENDOR_secret"] })],
    ["no geometry", glb({ meshes: [] })],
  ])("refuse %s and discard it", async (_, bytes) => {
    const { owner } = await makeWorkspace();
    await expect(upload(owner, bytes)).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await db.asset.count()).toBe(0);
  });

  it("refuse images that are not what they claim, and more bytes than declared", async () => {
    const { owner } = await makeWorkspace();
    await expect(upload(owner, new TextEncoder().encode("GIF89a not an image"), "TEXTURE")).rejects.toMatchObject({ code: "VALIDATION" });
    const { assetId } = await beginUpload(owner, { kind: "TEXTURE", name: "a.png", mimeType: "image/png", size: 8 });
    await expect(receiveUpload(owner, assetId, new Blob([PNG]).stream())).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(completeUpload(owner, assetId)).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("respect the plan and belong to one workspace", async () => {
    const free = await makeWorkspace("FREE");
    const other = await makeWorkspace();
    await expect(beginUpload(free.owner, { kind: "MODEL", name: "x", mimeType: "model/gltf-binary", size: 60 * 1024 ** 2 })).rejects.toMatchObject({ code: "LIMIT" });
    const texture = await upload(free.owner, PNG, "TEXTURE");
    await expect(deleteTexture(other.owner, texture.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(completeUpload(other.owner, texture.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("generation", () => {
  it("runs a job through to a library model", async () => {
    const { owner } = await makeWorkspace();
    const { jobId } = await generate3DModel(owner, { prompt: "a small table" });
    expect((await checkGeneration(owner, jobId)).status).toBe("RUNNING");
    await db.generationJob.update({ where: { id: jobId }, data: { providerJobId: String(Date.now() - 5000) } });
    const done = await checkGeneration(owner, jobId);
    expect(done.status).toBe("SUCCEEDED");
    const [model] = await listModels(owner);
    expect(model).toMatchObject({ id: done.modelId, source: "GENERATED" });
    expect(model!.versions[0]!.stats.size[0]).toBeGreaterThan(1900);
    const other = await makeWorkspace();
    await expect(checkGeneration(other.owner, jobId)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("billing", () => {
  const subscription = (workspaceId: string, status: string, price = "price_business") =>
    ({ id: "sub_1", status, customer: "cus_1", cancel_at_period_end: false, metadata: { workspaceId }, items: { data: [{ price: { id: price }, current_period_end: 1_900_000_000 }] } }) as unknown as Stripe.Subscription;

  it("accepts webhooks signed by Stripe and rejects others", () => {
    const payload = JSON.stringify({ id: "evt_1", object: "event", type: "customer.subscription.updated", data: { object: {} } });
    const header = new Stripe("sk_test_placeholder").webhooks.generateTestHeaderString({ payload, secret: "whsec_placeholder" });
    expect(readWebhook(payload, header).id).toBe("evt_1");
    expect(() => readWebhook(payload.replace("evt_1", "evt_2"), header)).toThrow(/signature/);
    expect(() => readWebhook("{}", "t=1,v1=bad")).toThrow(/signature/);
  });

  it("changes the plan from Stripe's state only", async () => {
    const { workspaceId } = await makeWorkspace("FREE");
    const plan = async () => effectivePlan(await db.subscription.findUniqueOrThrow({ where: { workspaceId } })).id;
    await storeSubscription(subscription(workspaceId, "active"));
    expect(await plan()).toBe("BUSINESS");
    await storeSubscription(subscription(workspaceId, "unpaid"));
    expect(await plan()).toBe("FREE");
    await storeSubscription(subscription(workspaceId, "active", "price_unknown"));
    expect(await plan()).toBe("FREE");
    await storeSubscription(subscription(workspaceId, "canceled"));
    expect(await db.subscription.findUniqueOrThrow({ where: { workspaceId } })).toMatchObject({ plan: "FREE", stripeSubscriptionId: null });
  });
});

describe("workspaces", () => {
  it("get unique, unreserved addresses", async () => {
    const user = await makeUser();
    const make = (name: string) => createWorkspace(user, { name, industry: "", focus: [] });
    const [a, b, c] = [await make("Café Näkymä"), await make("Café Näkymä"), await make("Admin")];
    expect(a.slug).toBe("cafe-nakyma");
    expect(b.slug).toMatch(/^cafe-nakyma-.+/);
    expect(c.slug).not.toBe("admin");
  });

  it("are deleted completely, by the owner, after confirmation", async () => {
    const { owner, workspaceId } = await makeWorkspace();
    const admin = await addMember(owner, "ADMIN");
    const asset = await upload(owner, glb());
    await createModel(owner, { name: "Bracket", assetId: asset.id, originalFormat: "glb", stats });
    await makeProject(owner);
    const { name } = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
    await expect(deleteWorkspace(admin, name)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(deleteWorkspace(owner, "nope")).rejects.toMatchObject({ code: "VALIDATION" });
    await deleteWorkspace(owner, name);
    expect(await Promise.all([db.project.count(), db.model.count(), db.asset.count(), db.workspaceMember.count()])).toEqual([0, 0, 0, 0]);
  });
});
