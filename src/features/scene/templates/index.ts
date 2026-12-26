import { chair, lamp, shelving, sofa, table } from "./furniture";
import { bottle, speaker, watch, wheel, windowUnit } from "./objects";
import { primitives } from "./primitives";
import type { TemplateDef } from "./types";

export const PRODUCT_TEMPLATES: TemplateDef[] = [sofa, chair, table, shelving, lamp, speaker, watch, bottle, wheel, windowUnit];
export const PRIMITIVES = primitives;

const byId = new Map([...PRODUCT_TEMPLATES, ...PRIMITIVES].map((template) => [template.id, template]));

export const findTemplate = (id: string) => byId.get(id);

export function getTemplate(id: string): TemplateDef {
  const template = byId.get(id);
  if (!template) throw new Error(`Unknown template "${id}"`);
  return template;
}
