import { produce } from "immer";
import { z } from "zod";
import { findVariant } from "../scene/materials/library";
import { hexColor, MATERIAL_CATEGORIES } from "../scene/materials/spec";
import { availableCategories, availableOptions, availableSlots, holds } from "../scene/rules";
import { findObject, setParam, setSlotMaterial, updatePart } from "../scene/document/operations";
import type { SceneDocument } from "../scene/document/schema";
import { getTemplate } from "../scene/templates";

/**
 * What an assistant may suggest. A closed list of reversible edits: it cannot delete, publish, share or upload.
 * Nothing here is applied until a person accepts it.
 */
export const operationSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("set_material"), objectId: z.string(), slot: z.string(), category: z.enum(MATERIAL_CATEGORIES), variant: z.string(), color: hexColor }),
  z.object({ type: z.literal("set_option"), objectId: z.string(), option: z.string(), value: z.union([z.number(), z.string(), z.boolean()]) }),
  z.object({ type: z.literal("set_component_visible"), objectId: z.string(), component: z.string(), visible: z.boolean() }),
  z.object({
    type: z.literal("set_rendering"),
    setting: z.enum(["lod", "ambientOcclusion", "maxTextureSize", "resolution"]),
    value: z.union([z.number(), z.boolean()]),
  }),
]);
export type Operation = z.infer<typeof operationSchema>;

export const proposalSchema = z.object({
  /** Short answer or explanation shown to the person. */
  message: z.string(),
  /** Zero or more alternatives, each a complete set of edits from the current state. */
  variants: z.array(z.object({ name: z.string(), operations: z.array(operationSchema) })),
  /** Text for the project description, when one was requested. */
  description: z.string().nullable(),
});
export type Proposal = z.infer<typeof proposalSchema>;

function apply(doc: SceneDocument, operation: Operation): boolean {
  if (operation.type === "set_rendering") {
    const { setting, value } = operation;
    if ((setting === "lod" || setting === "ambientOcclusion") && typeof value === "boolean") {
      doc.rendering[setting] = value;
      return true;
    }
    if (setting === "maxTextureSize" && (value === 512 || value === 1024 || value === 2048 || value === 4096)) {
      doc.rendering.maxTextureSize = value;
      return true;
    }
    if (setting === "resolution" && typeof value === "number" && value >= 0.5 && value <= 3) {
      doc.rendering.resolution = value;
      return true;
    }
    return false;
  }

  const object = findObject(doc, operation.objectId);
  if (!object || object.locked || object.source.type !== "template") return false;
  const { source } = object;
  const template = getTemplate(source.templateId);

  switch (operation.type) {
    case "set_material": {
      const slot = availableSlots(template, source).find((s) => s.key === operation.slot);
      const variant = findVariant(operation.category, operation.variant);
      if (!slot || !variant || !availableCategories(slot, source).includes(operation.category)) return false;
      setSlotMaterial(object, slot.key, { ...variant.spec, color: operation.color });
      return true;
    }
    case "set_option": {
      const param = template.params.find((p) => p.key === operation.option);
      const { value } = operation;
      if (!param || !holds(param.when, source)) return false;
      const valid =
        param.type === "toggle"
          ? typeof value === "boolean"
          : param.type === "choice"
            ? availableOptions(param, source).some((o) => o.value === value)
            : typeof value === "number" && value >= param.min && value <= param.max;
      if (valid) setParam(object, param.key, value);
      return valid;
    }
    case "set_component_visible": {
      if (!template.build(source.params).some((part) => part.key === operation.component)) return false;
      updatePart(object, operation.component, { hidden: operation.visible ? undefined : true });
      return true;
    }
  }
}

/** Applies what is valid and counts what is not, so the panel can say when a suggestion did not fit the product. */
export function applyOperations(doc: SceneDocument, operations: Operation[]): { document: SceneDocument; skipped: number } {
  let skipped = 0;
  const document = produce(doc, (draft) => {
    // Options first: they decide which materials are available.
    const ordered = [...operations].sort((a, b) => Number(b.type === "set_option") - Number(a.type === "set_option"));
    for (const operation of ordered) if (!apply(draft, operation)) skipped++;
  });
  return { document, skipped };
}
