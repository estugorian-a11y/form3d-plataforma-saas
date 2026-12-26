import { describe, expect, it } from "vitest";
import { produce } from "immer";
import { db } from "@/db/client";
import { setParam } from "@/features/scene/document/operations";
import { parseDocument } from "@/features/scene/document/schema";
import { createConfiguration, deleteConfiguration, duplicateConfiguration, listConfigurations, updateConfiguration } from "@/server/services/configurations";
import { createProject, createVersion, deleteProject, duplicateProject, getProject, listVersions, publishProject, restoreVersion, saveDocument, setArchived, unpublishProject, updateProject } from "@/server/services/projects";
import { makeProject, makeWorkspace, sofaDocument } from "./factories";

const widened = (width: number) => produce(sofaDocument(), (doc) => setParam(doc.objects[0]!, "width", width));

describe("projects", () => {
  it("enforces the plan's project limit, and frees a slot when one is archived", async () => {
    const { owner } = await makeWorkspace("FREE");
    const first = await makeProject(owner);
    await makeProject(owner);
    await makeProject(owner);
    await expect(makeProject(owner)).rejects.toMatchObject({ code: "LIMIT" });
    await setArchived(owner, first.id, true);
    await expect(makeProject(owner)).resolves.toBeTruthy();
    await expect(setArchived(owner, first.id, false)).rejects.toMatchObject({ code: "LIMIT" });
  });

  it("rejects unknown templates and malformed documents", async () => {
    const { owner } = await makeWorkspace();
    await expect(createProject(owner, { name: "x", description: "", templateId: "spaceship" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(createProject(owner, { name: "x", description: "", document: { schemaVersion: 1 } })).rejects.toThrow();
  });

  it("duplicates the document and its configurations without linking them", async () => {
    const { owner } = await makeWorkspace();
    const project = await makeProject(owner);
    await createConfiguration(owner, project.id, { name: "Wide", state: widened(3000) });
    const copy = await duplicateProject(owner, project.id);
    expect(copy.name).toBe("Lounge copy");
    expect(await listConfigurations(owner, copy.id)).toHaveLength(1);
    await deleteProject(owner, project.id);
    expect(await listConfigurations(owner, copy.id)).toHaveLength(1);
  });
});

describe("saving", () => {
  it("increments the revision and moves a draft to in progress", async () => {
    const { owner } = await makeWorkspace();
    const project = await makeProject(owner);
    expect(await saveDocument(owner, project.id, { baseRevision: 0, document: widened(2000) })).toEqual({ revision: 1 });
    expect(await getProject(owner, project.id)).toMatchObject({ revision: 1, status: "IN_PROGRESS" });
  });

  it("refuses to overwrite someone else's work", async () => {
    const { owner } = await makeWorkspace();
    const project = await makeProject(owner);
    const writes = await Promise.allSettled([2000, 2100, 2200].map((width) => saveDocument(owner, project.id, { baseRevision: 0, document: widened(width) })));
    expect(writes.filter((w) => w.status === "fulfilled")).toHaveLength(1);
    for (const write of writes) if (write.status === "rejected") expect(write.reason).toMatchObject({ code: "CONFLICT" });
  });
});

describe("versions", () => {
  it("numbers versions, describes what changed, and skips empty ones", async () => {
    const { owner } = await makeWorkspace();
    const project = await makeProject(owner);
    expect((await createVersion(owner, project.id)).version.number).toBe(1);
    expect((await createVersion(owner, project.id)).created).toBe(false);
    const document = parseDocument((await getProject(owner, project.id)).document);
    await saveDocument(owner, project.id, { baseRevision: 0, document: produce(document, (doc) => setParam(doc.objects[0]!, "width", 3000)) });
    const second = await createVersion(owner, project.id);
    expect(second.version).toMatchObject({ number: 2, changes: ["Width 228 cm → 300 cm"] });
  });

  it("restores an earlier version without losing the current draft", async () => {
    const { owner } = await makeWorkspace();
    const project = await makeProject(owner);
    const original = parseDocument(project.document);
    const { version } = await createVersion(owner, project.id);
    await saveDocument(owner, project.id, { baseRevision: 0, document: produce(original, (doc) => setParam(doc.objects[0]!, "width", 3000)) });
    const restored = await restoreVersion(owner, project.id, version.id);
    expect(restored.document).toEqual(original);
    expect(restored.revision).toBe(2);
    const versions = await listVersions(owner, project.id);
    expect(versions.map((v) => v.number)).toEqual([3, 2, 1]);
    expect(versions[0]!.label).toBe("Restored from version 1");
  });

  it("does not restore a version of another project", async () => {
    const { owner } = await makeWorkspace();
    const [a, b] = [await makeProject(owner), await makeProject(owner)];
    const { version } = await createVersion(owner, a.id);
    await expect(restoreVersion(owner, b.id, version.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("publishing", () => {
  it("pins the published version while the draft moves on", async () => {
    const { owner } = await makeWorkspace();
    const project = await makeProject(owner);
    const published = await publishProject(owner, project.id);
    const document = parseDocument(project.document);
    await saveDocument(owner, project.id, { baseRevision: 0, document: produce(document, (doc) => setParam(doc.objects[0]!, "width", 3000)) });
    expect(await getProject(owner, project.id)).toMatchObject({ status: "PUBLISHED", publishedVersionId: published.versionId });
    await expect(updateProject(owner, project.id, { status: "DRAFT" })).rejects.toMatchObject({ code: "CONFLICT" });
    await unpublishProject(owner, project.id);
    expect(await getProject(owner, project.id)).toMatchObject({ status: "READY", publishedVersionId: null });
  });

  it("refuses an empty project", async () => {
    const { owner } = await makeWorkspace();
    const project = await createProject(owner, { name: "Empty", description: "" });
    await expect(publishProject(owner, project.id)).rejects.toMatchObject({ code: "VALIDATION" });
  });
});

describe("configurations", () => {
  it("saves, updates with history, duplicates and deletes", async () => {
    const { owner } = await makeWorkspace();
    const project = await makeProject(owner);
    const document = parseDocument(project.document);
    const saved = await createConfiguration(owner, project.id, { name: "Walnut / Black / Large", state: document });
    const updated = await updateConfiguration(owner, project.id, saved.id, { state: produce(document, (doc) => setParam(doc.objects[0]!, "arms", "slim")) });
    expect(updated.versions).toBe(2);
    const history = await db.configurationVersion.findMany({ where: { configurationId: saved.id }, orderBy: { number: "asc" } });
    expect(history[1]!.changes).toEqual(["Armrests Classic → Slim"]);
    await duplicateConfiguration(owner, project.id, saved.id);
    await deleteConfiguration(owner, project.id, saved.id);
    expect((await listConfigurations(owner, project.id)).map((c) => c.name)).toEqual(["Walnut / Black / Large copy"]);
  });

  it("cannot be reached through another project", async () => {
    const { owner } = await makeWorkspace();
    const [a, b] = [await makeProject(owner), await makeProject(owner)];
    const saved = await createConfiguration(owner, a.id, { name: "A", state: sofaDocument() });
    await expect(updateConfiguration(owner, b.id, saved.id, { name: "B" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
