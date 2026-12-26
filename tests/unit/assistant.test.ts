import { describe, expect, it } from "vitest";
import { createDocument, createModelObject, createTemplateObject } from "@/features/scene/document/create";
import { getDimensions } from "@/features/scene/document/dimensions";
import type { SceneDocument } from "@/features/scene/document/schema";
import { applyOperations, proposalSchema } from "@/features/assistant/proposal";
import { proposeFromRules } from "@/features/assistant/rules";
import { describeScene } from "@/server/ai/anthropic";

const ask = (document: SceneDocument, prompt: string) => {
  const proposal = proposeFromRules({ prompt, document, unit: "cm", projectName: "Harbour" });
  expect(proposalSchema.safeParse(proposal).success).toBe(true);
  const result = applyOperations(document, proposal.variants[0]?.operations ?? []);
  const object = result.document.objects[0]!;
  const source = object.source.type === "template" ? object.source : null;
  return { proposal, ...result, source: source!, object };
};
const doc = (id: string) => createDocument([createTemplateObject(id)]);

describe("built-in matching", () => {
  it("answers the example in the brief", () => {
    const { source, skipped } = ask(doc("lamp"), "Create a modern black aluminum version.");
    expect(skipped).toBe(0);
    expect(source.slots.shade).toMatchObject({ category: "metal", variant: "aluminium", color: "#26282a" });
    expect(source.slots.stem).toMatchObject({ variant: "aluminium" });
  });

  it("keeps materials on the parts they were named for", () => {
    const { source } = ask(doc("sofa"), "green wool upholstery and oak legs");
    expect(source.slots.upholstery).toMatchObject({ category: "fabric", variant: "wool" });
    expect(source.slots.legs).toMatchObject({ category: "wood", variant: "oak" });
  });

  it("understands sizes, counts and options", () => {
    const { object, source } = ask(doc("sofa"), "3 m wide with slim arms, sled legs, three seats and no pillows");
    expect(getDimensions(object)[0]!.mm).toBe(3000);
    expect(source.params).toMatchObject({ arms: "slim", legs: "sled", seats: 3, pillows: false });
  });

  it("keeps sizes inside what the product allows", () => {
    expect(getDimensions(ask(doc("sofa"), "make it 9 m wide").object)[0]!.mm).toBe(3400);
  });

  it("offers several variants, a factual description and explanations", () => {
    expect(ask(doc("chair"), "suggest some variants").proposal.variants).toHaveLength(3);
    expect(ask(doc("sofa"), "write a description").proposal.description).toContain("Harbour is a sofa with upholstery in aniline, cognac");
    expect(ask(doc("sofa"), "what is roughness?").proposal).toMatchObject({ variants: [], message: expect.stringContaining("scatters light") });
  });

  it("says when it cannot help, without proposing anything", () => {
    expect(ask(doc("sofa"), "book a flight").proposal.variants).toEqual([]);
    const imported = createDocument([createModelObject("Part", { modelId: "m", versionId: "v", assetId: "a", size: [1, 1, 1] })]);
    expect(proposeFromRules({ prompt: "make it black", document: imported, unit: "cm", projectName: "x" }).variants).toEqual([]);
  });
});

describe("applying proposals", () => {
  it("never changes the original and skips what does not fit", () => {
    const document = doc("sofa");
    const snapshot = JSON.stringify(document);
    const objectId = document.objects[0]!.id;
    const { skipped } = applyOperations(document, [
      { type: "set_material", objectId, slot: "upholstery", category: "glass", variant: "clear", color: "#ffffff" },
      { type: "set_material", objectId, slot: "nope", category: "wood", variant: "oak", color: "#ffffff" },
      { type: "set_option", objectId, option: "width", value: 1e9 },
      { type: "set_option", objectId, option: "arms", value: "wings" },
      { type: "set_option", objectId: "ghost", option: "arms", value: "slim" },
      { type: "set_rendering", setting: "maxTextureSize", value: 9999 },
    ]);
    expect(skipped).toBe(6);
    expect(JSON.stringify(document)).toBe(snapshot);
  });

  it("leaves locked objects alone", () => {
    const document = doc("sofa");
    document.objects[0]!.locked = true;
    expect(applyOperations(document, [{ type: "set_option", objectId: document.objects[0]!.id, option: "arms", value: "slim" }]).skipped).toBe(1);
  });
});

it("sends a model only what it needs", () => {
  const document = doc("sofa");
  document.objects.push(createModelObject("Upload", { modelId: "m", versionId: "v", assetId: "secret-asset", size: [1, 1, 1] }));
  expect(JSON.stringify(describeScene({ prompt: "", document, unit: "cm", projectName: "x" }))).not.toContain("secret-asset");
});
