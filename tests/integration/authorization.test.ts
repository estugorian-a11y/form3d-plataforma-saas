import { describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { authorize, authorizeProject } from "@/server/authz";
import { deleteProject, getProject, listProjects, publishProject, saveDocument, setProjectAccess, updateProject } from "@/server/services/projects";
import { listActivity } from "@/server/services/activity";
import { addMember, makeProject, makeUser, makeWorkspace, sofaDocument } from "./factories";

describe("workspace isolation", () => {
  it("answers NOT_FOUND to people from other workspaces, for every kind of access", async () => {
    const a = await makeWorkspace();
    const b = await makeWorkspace();
    const project = await makeProject(a.owner);

    await expect(authorize(b.user.id, a.workspaceId, "project:read")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(authorizeProject(b.user.id, project.id, "project:read")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getProject(b.owner, project.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(updateProject(b.owner, project.id, { name: "Stolen" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(deleteProject(b.owner, project.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await listProjects(b.owner)).toEqual([]);
  });

  it("does not let a document reference files of another workspace", async () => {
    const a = await makeWorkspace();
    const b = await makeWorkspace();
    const foreign = await db.asset.create({ data: { workspaceId: b.workspaceId, kind: "TEXTURE", status: "READY", name: "x", mimeType: "image/png", size: 1, storageKey: "foreign" } });
    const project = await makeProject(a.owner);
    const document = sofaDocument();
    const source = document.objects[0]!.source;
    if (source.type !== "template") throw new Error("expected a template");
    source.slots.upholstery = { ...source.slots.upholstery!, mapAssetId: foreign.id };
    await expect(saveDocument(a.owner, project.id, { baseRevision: 0, document })).rejects.toMatchObject({ code: "VALIDATION" });
  });
});

describe("roles", () => {
  it("lets viewers read but not write", async () => {
    const { owner } = await makeWorkspace();
    const viewer = await addMember(owner, "VIEWER");
    const project = await makeProject(owner);
    await expect(getProject(viewer, project.id)).resolves.toMatchObject({ id: project.id });
    await expect(updateProject(viewer, project.id, { name: "No" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(saveDocument(viewer, project.id, { baseRevision: 0, document: sofaDocument() })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(publishProject(viewer, project.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(makeProject(viewer)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("lets editors delete their own projects only, and admins any", async () => {
    const { owner } = await makeWorkspace();
    const editor = await addMember(owner, "EDITOR");
    const admin = await addMember(owner, "ADMIN");
    const theirs = await makeProject(owner);
    const own = await makeProject(editor);
    await expect(deleteProject(editor, theirs.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(deleteProject(editor, own.id)).resolves.toBeUndefined();
    await expect(deleteProject(admin, theirs.id)).resolves.toBeUndefined();
  });

  it("stops working for a member as soon as they are removed", async () => {
    const { owner, workspaceId } = await makeWorkspace();
    const editor = await addMember(owner, "EDITOR");
    const project = await makeProject(owner);
    await db.workspaceMember.deleteMany({ where: { workspaceId, userId: editor.userId! } });
    await expect(authorizeProject(editor.userId!, project.id, "project:read")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("restricted projects", () => {
  it("are visible to the owner, chosen members and admins, everywhere they could appear", async () => {
    const { owner } = await makeWorkspace();
    const [author, chosen, other, admin] = [await addMember(owner, "EDITOR"), await addMember(owner, "VIEWER"), await addMember(owner, "EDITOR"), await addMember(owner, "ADMIN")];
    const project = await makeProject(author, "Secret");
    await setProjectAccess(author, project.id, { visibility: "RESTRICTED", memberIds: [chosen.userId!] });

    for (const actor of [author, chosen, admin, owner]) await expect(getProject(actor, project.id)).resolves.toBeTruthy();
    await expect(getProject(other, project.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await listProjects(other)).toEqual([]);
    expect(await listActivity(other)).toEqual([]);
    expect((await listActivity(chosen)).map((entry) => entry.type)).toContain("project.created");
  });

  it("ignore people who are not members of the workspace", async () => {
    const { owner } = await makeWorkspace();
    const stranger = await makeUser();
    const project = await makeProject(owner);
    await setProjectAccess(owner, project.id, { visibility: "RESTRICTED", memberIds: [stranger.id] });
    expect(await db.projectMember.count()).toBe(0);
  });

  it("need a plan that includes them", async () => {
    const { owner } = await makeWorkspace("PRO");
    const project = await makeProject(owner);
    await expect(setProjectAccess(owner, project.id, { visibility: "RESTRICTED", memberIds: [] })).rejects.toMatchObject({ code: "LIMIT" });
  });
});
