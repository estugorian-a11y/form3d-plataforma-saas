import type { MaterialCategory, MaterialSpec } from "./materials/spec";
import { VARIANTS } from "./materials/library";
import type { Condition, ParamDef, ParamValue, ParamValues, SlotDef, SlotValues, TemplateDef } from "./templates/types";

export interface Selection {
  params: ParamValues;
  slots: SlotValues;
}

export function holds(condition: Condition | undefined, selection: Selection): boolean {
  if (!condition) return true;
  const { param, slot, not } = condition;
  if (param && !param.in.includes(selection.params[param.key] as ParamValue)) return false;
  if (slot) {
    const chosen = selection.slots[slot.key];
    if (!chosen || !slot.category.includes(chosen.category)) return false;
  }
  return not ? !holds(not, selection) : true;
}

export const availableParams = (template: TemplateDef, selection: Selection): ParamDef[] =>
  template.params.filter((param) => holds(param.when, selection));

export const availableSlots = (template: TemplateDef, selection: Selection): SlotDef[] =>
  template.slots.filter((slot) => holds(slot.when, selection));

export const availableOptions = (param: Extract<ParamDef, { type: "choice" }>, selection: Selection) =>
  param.options.filter((option) => holds(option.when, selection));

export const availableCategories = (slot: SlotDef, selection: Selection): MaterialCategory[] =>
  slot.categories.filter((entry) => holds(entry.when, selection)).map((entry) => entry.category);

function coerceParam(param: ParamDef, value: ParamValue | undefined): ParamValue {
  switch (param.type) {
    case "length":
    case "count": {
      const number = typeof value === "number" && Number.isFinite(value) ? value : param.default;
      const clamped = Math.min(param.max, Math.max(param.min, number));
      return param.type === "count" ? Math.round(clamped) : clamped;
    }
    case "toggle":
      return typeof value === "boolean" ? value : param.default;
    case "choice":
      return param.options.some((o) => o.value === value) ? (value as string) : param.default;
  }
}

export const defaultMaterialFor = (category: MaterialCategory): MaterialSpec => VARIANTS[category][0]!.spec;

/**
 * Makes a selection valid: fills gaps, clamps numbers, and replaces choices whose conditions no longer hold.
 * Conditions may chain, so this repeats until nothing changes. The bound stops a contradictory template from looping.
 */
export function normalizeSelection(template: TemplateDef, input: Partial<Selection>): Selection {
  const selection: Selection = { params: {}, slots: {} };
  for (const param of template.params) selection.params[param.key] = coerceParam(param, input.params?.[param.key]);
  for (const slot of template.slots) {
    const chosen = input.slots?.[slot.key];
    selection.slots[slot.key] =
      chosen && slot.categories.some((c) => c.category === chosen.category) ? chosen : slot.default;
  }

  for (let pass = 0; pass < 8; pass++) {
    let changed = false;
    for (const param of template.params) {
      if (param.type !== "choice") continue;
      const options = availableOptions(param, selection);
      if (options.length && !options.some((o) => o.value === selection.params[param.key])) {
        selection.params[param.key] = options[0]!.value;
        changed = true;
      }
    }
    for (const slot of template.slots) {
      const categories = availableCategories(slot, selection);
      if (categories.length && !categories.includes(selection.slots[slot.key]!.category)) {
        selection.slots[slot.key] = categories.includes(slot.default.category) ? slot.default : defaultMaterialFor(categories[0]!);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return selection;
}
