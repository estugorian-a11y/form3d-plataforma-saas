import { produce } from "immer";
import { describe, expect, it } from "vitest";
import { createDocument, createModelObject, createTemplateObject } from "@/features/scene/document/create";
import { describeChanges, describeDocument } from "@/features/scene/document/describe";
import { bakeScale, getDimensions, setDimension } from "@/features/scene/document/dimensions";
import * as grouping from "@/features/scene/document/grouping";
import * as operations from "@/features/scene/document/operations";
import { parseDocument, type SceneObject } from "@/features/scene/document/schema";
import { worldMatrix } from "@/features/scene/document/transform";
import { material } from "@/features/scene/materials/library";

const ops = { ...operations, ...grouping };

const template = (object: SceneObject) => {
  if (object.source.type !== "template") throw new Error("expected a template");
  return object.source;
};
const scene = (...ids: string[]) => createDocument(ids.map((id) => createTemplateObject(id)));
const dims = (object: SceneObject) => getDimensions(object).map((d) => Math.round(d.mm));

describe("validation", () => {
  it("round-trips through JSON", () => {
    const doc = scene("sofa", "watch");
    expect(parseDocument(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });

  it("rejects cycles, missing parents, duplicate ids and unknown templates", () => {
    const base = scene("sofa", "chair");
    const [a, b] = base.objects as [SceneObject, SceneObject];
    const broken = (patch: Partial<SceneObject>) => ({ ...base, objects: [a, { ...b, ...patch }] });
    expect(() => parseDocument(broken({ parentId: "missing" }))).toThrow();
    expect(() => parseDocument(broken({ parentId: a.id }))).toThrow();
    expect(() => parseDocument(broken({ id: a.id }))).toThrow();
    expect(() => parseDocument(broken({ source: { ...template(b), templateId: "nope" } }))).toThrow();
    const group: SceneObject = { ...b, id: "g1", parentId: "g1", source: { type: "group" }, parts: {} };
    expect(() => parseDocument({ ...base, objects: [group] })).toThrow();
  });

  it("clamps values outside a product's range instead of trusting them", () => {
    const doc = scene("sofa");
    template(doc.objects[0]!).params.width = 1e9;
    expect(template(parseDocument(doc).objects[0]!).params.width).toBe(3400);
  });
});

describe("dimensions", () => {
  it("changes one side, or all of them in proportion", () => {
    const sofa = createTemplateObject("sofa");
    setDimension(sofa, 0, 3000, false);
    expect(dims(sofa)).toEqual([3000, 790, 960]);
    const other = createTemplateObject("table");
    setDimension(other, 0, 2200, true);
    expect(dims(other)).toEqual([2200, 814, 1045]);
  });

  it("limits a proportional change so that no side leaves its range", () => {
    const sofa = createTemplateObject("sofa");
    setDimension(sofa, 0, 3400, true);
    const [w, h, d] = getDimensions(sofa).map((x) => x.mm) as [number, number, number];
    expect(d).toBeLessThanOrEqual(1250);
    expect(h).toBeLessThanOrEqual(1050);
    expect(w / h).toBeCloseTo(2280 / 790, 2);
  });

  it("scales imported models from their natural size", () => {
    const model = createModelObject("Part", { modelId: "m", versionId: "v", assetId: "a", size: [100, 50, 20] });
    setDimension(model, 0, 200, true);
    expect(dims(model)).toEqual([200, 100, 40]);
    expect(model.transform.scale).toEqual([2, 2, 2]);
  });

  it("turns a scale gesture on a product into new dimensions", () => {
    const sofa = createTemplateObject("sofa");
    sofa.transform.scale = [1.2, 1, 10];
    bakeScale(sofa);
    expect(dims(sofa)).toEqual([2736, 790, 1250]);
    expect(sofa.transform.scale).toEqual([1, 1, 1]);
  });
});

describe("dependent options", () => {
  it("switches the leg material when the leg style no longer allows it", () => {
    const sofa = createTemplateObject("sofa");
    expect(template(sofa).slots.legs!.category).toBe("wood");
    ops.setParam(sofa, "legs", "sled");
    expect(template(sofa).slots.legs!.category).toBe("metal");
    ops.setSlotMaterial(sofa, "legs", material("wood", "oak"));
    expect(template(sofa).slots.legs!.category).toBe("metal");
  });

  it("follows chains of conditions", () => {
    const table = createTemplateObject("table");
    ops.setParam(table, "base", "pedestal");
    ops.setSlotMaterial(table, "base", material("metal", "brass"));
    ops.setParam(table, "base", "legs");
    ops.setParam(table, "shape", "oval");
    expect(template(table).params.base).toBe("trestle");
  });
});

describe("materials", () => {
  it("lets a component differ, until its slot is set again", () => {
    const chair = createTemplateObject("chair");
    ops.updatePart(chair, "back", { material: material("wood", "walnut") });
    expect(chair.parts.back?.material?.variant).toBe("walnut");
    ops.setSlotMaterial(chair, "hardware", material("metal", "chrome"));
    expect(chair.parts.back?.material?.variant).toBe("walnut");
    ops.setSlotMaterial(chair, "frame", material("wood", "ash"));
    expect(chair.parts.back).toBeUndefined();
  });
});

describe("structure", () => {
  it("groups and ungroups without moving anything", () => {
    let doc = scene("sofa", "table", "lamp");
    const [a, b] = doc.objects as [SceneObject, SceneObject];
    doc = produce(doc, (d) => {
      d.objects[0]!.transform = { position: [1000, 0, 500], rotation: [0, 40, 0], scale: [1, 1, 1] };
    });
    const before = worldMatrix(doc, a.id).elements;
    let groupId = "";
    const grouped = produce(doc, (d) => {
      groupId = ops.groupObjects(d, [a.id, b.id])!;
      ops.findObject(d, groupId)!.transform.rotation = [0, 0, 0];
    });
    expect(ops.childrenOf(grouped, groupId)).toHaveLength(2);
    worldMatrix(grouped, a.id).elements.forEach((value, i) => expect(value).toBeCloseTo(before[i]!, 1));
    const ungrouped = produce(grouped, (d) => void ops.ungroup(d, groupId));
    worldMatrix(ungrouped, a.id).elements.forEach((value, i) => expect(value).toBeCloseTo(before[i]!, 1));
    expect(() => parseDocument(grouped)).not.toThrow();
  });

  it("duplicates groups with their children and fresh ids", () => {
    let doc = scene("sofa", "table");
    let copies: string[] = [];
    doc = produce(doc, (d) => {
      const group = ops.groupObjects(d, d.objects.map((o) => o.id))!;
      copies = ops.duplicateObjects(d, [group, d.objects[1]!.id], 100);
    });
    expect(copies).toHaveLength(1);
    expect(doc.objects).toHaveLength(6);
    expect(new Set(doc.objects.map((o) => o.id)).size).toBe(6);
    expect(doc.objects.filter((o) => o.source.type === "group").map((o) => o.name)).toEqual(["Group", "Group 2"]);
    expect(() => parseDocument(doc)).not.toThrow();
  });

  it("never deletes locked objects", () => {
    const doc = produce(scene("sofa", "table"), (d) => {
      d.objects[0]!.locked = true;
      ops.removeObjects(d, d.objects.map((o) => o.id));
    });
    expect(doc.objects.map((o) => o.name)).toEqual(["Sofa"]);
  });

  it("refuses to nest a group inside itself", () => {
    const doc = produce(scene("sofa"), (d) => {
      const inner = ops.groupObjects(d, [d.objects[0]!.id])!;
      const outer = ops.groupObjects(d, [inner])!;
      ops.moveInto(d, outer, inner);
      expect(ops.findObject(d, outer)!.parentId).toBeNull();
    });
    expect(() => parseDocument(doc)).not.toThrow();
  });
});

describe("change descriptions", () => {
  it("reads like a person wrote it", () => {
    const before = scene("sofa");
    const after = produce(before, (d) => {
      const sofa = d.objects[0]!;
      ops.setParam(sofa, "arms", "slim");
      setDimension(sofa, 0, 2400, false);
      ops.setSlotMaterial(sofa, "upholstery", material("fabric", "wool", "Moss"));
      ops.addObject(d, createTemplateObject("lamp"));
    });
    expect(describeChanges(before, after, "cm")).toEqual([
      "Added Floor lamp",
      "Sofa: Width 228 cm → 240 cm",
      "Sofa: Armrests Classic → Slim",
      "Sofa: Upholstery Aniline, Cognac → Wool, Moss",
    ]);
    expect(describeChanges(before, before, "cm")).toEqual([]);
  });

  it("leaves out options that do not apply", () => {
    const doc = produce(scene("sofa"), (d) => ops.setParam(d.objects[0]!, "backrest", false));
    expect(describeDocument(doc, "cm").map((a) => a.label)).not.toContain("Throw pillows");
  });
});
