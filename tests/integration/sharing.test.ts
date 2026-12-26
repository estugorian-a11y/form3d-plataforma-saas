import { describe, expect, it } from "vitest";
import { produce } from "immer";
import { db } from "@/db/client";
import { setParam } from "@/features/scene/document/operations";
import { parseDocument } from "@/features/scene/document/schema";
import { getAnalytics, publicEventSchema, recordEvent, visitorHash } from "@/server/services/analytics";
import { publishProject, saveDocument } from "@/server/services/projects";
import { createShareLink, createShareSchema, openShareLink, openSharedAsset, revokeShareLink, unlockShareLink, updateShareLink } from "@/server/services/share";
import { addMember, makeProject, makeWorkspace, PNG, upload } from "./factories";

const nobody = { userId: null, proof: undefined };
const options = (input: object) => createShareSchema.parse(input);

describe("public links", () => {
  it("show nothing until the project is published, and then only the published version", async () => {
    const { owner } = await makeWorkspace();
    const project = await makeProject(owner);
    const link = await createShareLink(owner, project.id, options({ access: "PUBLIC" }));
    expect(await openShareLink(link.token, nobody)).toEqual({ state: "unpublished" });

    await publishProject(owner, project.id);
    const document = parseDocument(project.document);
    await saveDocument(owner, project.id, { baseRevision: 0, document: produce(document, (doc) => setParam(doc.objects[0]!, "width", 3000)) });
    const opened = await openShareLink(link.token, nobody);
    expect(opened.state === "open" && opened.document).toEqual(document);
  });

  it("stop working when revoked, expired or when the project is archived", async () => {
    const { owner } = await makeWorkspace();
    const project = await makeProject(owner);
    await publishProject(owner, project.id);
    const [a, b, c] = await Promise.all([1, 2, 3].map(() => createShareLink(owner, project.id, options({ access: "PUBLIC" }))));
    await revokeShareLink(owner, a!.id);
    await updateShareLink(owner, b!.id, { expiresAt: new Date(Date.now() - 1000) });
    expect(await openShareLink(a!.token, nobody)).toEqual({ state: "gone" });
    expect(await openShareLink(b!.token, nobody)).toEqual({ state: "gone" });
    expect((await openShareLink(c!.token, nobody)).state).toBe("open");
    await db.project.update({ where: { id: project.id }, data: { archivedAt: new Date() } });
    expect(await openShareLink(c!.token, nobody)).toEqual({ state: "gone" });
    expect(await openShareLink("not-a-token", nobody)).toEqual({ state: "gone" });
  });
});

describe("private links", () => {
  it("open the draft for members and ask others to sign in", async () => {
    const { owner } = await makeWorkspace();
    const outsider = await makeWorkspace();
    const viewer = await addMember(owner, "VIEWER");
    const project = await makeProject(owner);
    const link = await createShareLink(owner, project.id, options({ access: "PRIVATE" }));
    expect((await openShareLink(link.token, { userId: viewer.userId, proof: undefined })).state).toBe("open");
    expect(await openShareLink(link.token, nobody)).toEqual({ state: "sign-in" });
    expect(await openShareLink(link.token, { userId: outsider.user.id, proof: undefined })).toEqual({ state: "sign-in" });
  });

  it("open with the password, and lock again when it changes", async () => {
    const { owner } = await makeWorkspace();
    const project = await makeProject(owner);
    const link = await createShareLink(owner, project.id, options({ access: "PRIVATE", password: "showroom" }));
    expect(await openShareLink(link.token, nobody)).toEqual({ state: "password" });
    await expect(unlockShareLink(link.token, "wrong", "1.1.1.1")).rejects.toMatchObject({ code: "VALIDATION" });
    const { proof } = await unlockShareLink(link.token, "showroom", "1.1.1.1");
    expect((await openShareLink(link.token, { userId: null, proof })).state).toBe("open");
    await updateShareLink(owner, link.id, { password: "changed" });
    expect(await openShareLink(link.token, { userId: null, proof })).toEqual({ state: "password" });
  });

  it("limit password attempts", async () => {
    const { owner } = await makeWorkspace();
    const project = await makeProject(owner);
    const link = await createShareLink(owner, project.id, options({ access: "PRIVATE", password: "showroom" }));
    for (let i = 0; i < 10; i++) await expect(unlockShareLink(link.token, "x", "2.2.2.2")).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(unlockShareLink(link.token, "showroom", "2.2.2.2")).rejects.toMatchObject({ code: "RATE_LIMITED" });
  });
});

describe("files behind a link", () => {
  it("are readable only when the shared scene uses them", async () => {
    const { owner } = await makeWorkspace();
    const [used, unused] = [await upload(owner, PNG, "TEXTURE"), await upload(owner, PNG, "TEXTURE")];
    const project = await makeProject(owner);
    const document = produce(parseDocument(project.document), (doc) => {
      const source = doc.objects[0]!.source;
      if (source.type === "template") source.slots.upholstery!.mapAssetId = used.id;
    });
    await saveDocument(owner, project.id, { baseRevision: 0, document });
    await publishProject(owner, project.id);
    const link = await createShareLink(owner, project.id, options({ access: "PUBLIC" }));
    await expect(openSharedAsset(link.token, used.id, nobody)).resolves.toMatchObject({ id: used.id });
    await expect(openSharedAsset(link.token, unused.id, nobody)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("embeds", () => {
  it("need a public link and a plan that includes them", async () => {
    const pro = await makeWorkspace("PRO");
    const free = await makeWorkspace("FREE");
    const [a, b] = [await makeProject(pro.owner), await makeProject(free.owner)];
    await expect(createShareLink(pro.owner, a.id, options({ access: "PRIVATE", allowEmbed: true }))).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(createShareLink(free.owner, b.id, options({ access: "PUBLIC", allowEmbed: true }))).rejects.toMatchObject({ code: "LIMIT" });
    await expect(createShareLink(pro.owner, a.id, options({ access: "PUBLIC", allowEmbed: true }))).resolves.toMatchObject({ allowEmbed: true });
  });

  it("normalise domains and refuse anything that could break out of the header", () => {
    expect(options({ access: "PUBLIC", allowedDomains: ["https://Example.com/shop", "*.example.com"] }).allowedDomains).toEqual(["example.com", "*.example.com"]);
    for (const bad of ["example.com; script-src *", "*", "exa mple.com", "'self'"]) expect(() => options({ access: "PUBLIC", allowedDomains: [bad] })).toThrow();
  });
});

describe("analytics", () => {
  it("starts empty and counts only what was recorded", async () => {
    const { owner } = await makeWorkspace();
    const project = await makeProject(owner);
    const empty = await getAnalytics(owner, "30");
    expect(empty.totals).toEqual({ views: 0, visitors: 0, changes: 0, shares: 0, conversions: 0 });
    expect(empty.days).toHaveLength(30);
    expect(empty.materials).toEqual([]);

    const link = await createShareLink(owner, project.id, options({ access: "PUBLIC" }));
    const target = { id: link.id, workspaceId: owner.workspaceId, projectId: project.id };
    const event = (type: string, label?: string) => publicEventSchema.parse({ token: link.token, type, label });
    await recordEvent(target, event("MODEL_VIEW"), "a");
    await recordEvent(target, event("MODEL_VIEW"), "a");
    await recordEvent(target, event("MODEL_VIEW"), "b");
    await recordEvent(target, event("MATERIAL_SELECT", "Oak, Natural"), "a");
    await recordEvent(target, event("CONVERSION"), "b");

    const report = await getAnalytics(owner, "7");
    expect(report.totals).toEqual({ views: 3, visitors: 2, changes: 1, shares: 1, conversions: 1 });
    expect(report.days.at(-1)!.views).toBe(3);
    expect(report.materials).toEqual([{ label: "Oak, Natural", count: 1 }]);
    expect(report.projects[0]).toMatchObject({ id: project.id, views: 3, changes: 1, conversions: 1 });

    const other = await makeWorkspace();
    expect((await getAnalytics(other.owner, "30", project.id)).totals.views).toBe(0);
  });

  it("recognises a visitor for one day only", () => {
    const [day1, day2] = [new Date("2026-01-01T10:00:00Z"), new Date("2026-01-02T10:00:00Z")];
    expect(visitorHash("1.2.3.4", "x", day1)).toBe(visitorHash("1.2.3.4", "x", day1));
    expect(visitorHash("1.2.3.4", "x", day1)).not.toBe(visitorHash("1.2.3.4", "x", day2));
  });
});
