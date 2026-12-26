import { CATEGORY_LABELS, describeMaterial, VARIANTS } from "../scene/materials/library";
import type { MaterialCategory } from "../scene/materials/spec";
import { MATERIAL_CATEGORIES } from "../scene/materials/spec";
import { getDimensions } from "../scene/document/dimensions";
import type { SceneDocument, SceneObject, TemplateSource } from "../scene/document/schema";
import { availableCategories, availableOptions, availableParams, availableSlots } from "../scene/rules";
import { getTemplate } from "../scene/templates";
import type { SlotDef } from "../scene/templates/types";
import { formatLength, parseLength, type LengthUnit } from "../scene/units";
import { explain } from "./glossary";
import type { Operation, Proposal } from "./proposal";

/**
 * Matches a request against the options a product really has, using word lists. This is not an AI model
 * and the interface says so. It keeps the assistant useful when no model is connected.
 */

type TemplateObject = SceneObject & { source: TemplateSource };

export interface AssistantRequest {
  prompt: string;
  document: SceneDocument;
  /** Object the request is about. Falls back to the first configurable one. */
  objectId?: string;
  unit: LengthUnit;
  projectName: string;
}

const COLORS: Record<string, string> = {
  black: "#1c1d1f",
  white: "#eceae5",
  grey: "#8b8f92",
  gray: "#8b8f92",
  graphite: "#43474a",
  brown: "#5c3e2b",
  beige: "#cfc0a5",
  cream: "#e6e1d6",
  green: "#6b7257",
  blue: "#2f4a68",
  red: "#8c3029",
  orange: "#b5652f",
  teal: "#2d5760",
  petrol: "#2d5760",
  silver: "#c9cccd",
  gold: "#c9a14e",
};

const SYNONYMS: [RegExp, MaterialCategory, string][] = [
  [/\balumini?um\b/, "metal", "aluminium"],
  [/\b(stainless|steel)\b/, "metal", "steel"],
  [/\bgold\b/, "metal", "brass"],
  [/\bboucl[eé]\b/, "fabric", "boucle"],
  [/\b(powder[- ]?coated|painted metal)\b/, "metal", "powder"],
  [/\bmarble\b/, "stone", "marble"],
  [/\b(cloth|textile|upholstered)\b/, "fabric", "wool"],
];

const words = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}.,'"/%-]+/gu, " ")} `;
const mentions = (text: string, term: string) => new RegExp(`(^|[^\\p{L}])${term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?($|[^\\p{L}])`, "u").test(text);

const isTemplate = (object: SceneObject): object is TemplateObject => object.source.type === "template";

function findMaterial(text: string): { category: MaterialCategory; variant: string } | null {
  for (const category of MATERIAL_CATEGORIES) {
    for (const variant of VARIANTS[category]) if (mentions(text, variant.label) || mentions(text, variant.id)) return { category, variant: variant.id };
  }
  for (const [pattern, category, variant] of SYNONYMS) if (pattern.test(text)) return { category, variant };
  for (const category of MATERIAL_CATEGORIES) if (mentions(text, CATEGORY_LABELS[category])) return { category, variant: VARIANTS[category][0]!.id };
  return null;
}

const findColor = (text: string) => Object.keys(COLORS).find((name) => mentions(text, name));

/** Prefers a stocked shade over a generic one. */
function shade(category: MaterialCategory, variantId: string, colorName: string | undefined): string {
  const variant = VARIANTS[category].find((v) => v.id === variantId)!;
  if (!colorName) return variant.colors[0]!.color;
  const wanted = colorName === "gray" ? "grey" : colorName;
  return variant.colors.find((c) => c.name.toLowerCase().includes(wanted))?.color ?? COLORS[colorName]!;
}

function materialOperations(text: string, object: TemplateObject): Operation[] {
  const template = getTemplate(object.source.templateId);
  const slots = availableSlots(template, object.source);
  const named = slots.filter((slot) => mentions(text, slot.label) || mentions(text, slot.key));

  // "walnut legs and black leather upholstery" is read one phrase at a time.
  const phrases = named.length > 1 ? text.split(/,| and | with /) : [text];
  return phrases.flatMap((phrase) => {
    const found = findMaterial(phrase);
    const color = findColor(phrase);
    if (!found && !color) return [];
    const targets = slots.filter((slot) => mentions(phrase, slot.label) || mentions(phrase, slot.key));
    const accepts = (slot: SlotDef) => !found || availableCategories(slot, object.source).includes(found.category);
    const chosen = (targets.length ? targets : found ? slots : slots.slice(0, 1)).filter(accepts);
    return chosen.map<Operation>((slot) => {
      const current = object.source.slots[slot.key]!;
      const category = found?.category ?? current.category;
      const variant = found?.variant ?? (VARIANTS[category].some((v) => v.id === current.variant) ? current.variant : VARIANTS[category][0]!.id);
      return { type: "set_material", objectId: object.id, slot: slot.key, category, variant, color: shade(category, variant, color) };
    });
  });
}

const AXES = [
  { words: "width|wide|wider|narrower|narrow|diameter", axis: 0 },
  { words: "height|high|tall|taller|lower|shorter", axis: 1 },
  { words: "depth|deep|deeper|shallower", axis: 2 },
] as const;
const LENGTH = String.raw`(\d+(?:[.,]\d+)?\s*(?:mm|cm|m|in|ft|"|')?)`;

function dimensionOperations(text: string, object: TemplateObject, unit: LengthUnit): Operation[] {
  const template = getTemplate(object.source.templateId);
  const dimensions = getDimensions(object);
  const param = (axis: number) => template.params.find((p) => p.type === "length" && p.axis === axis);
  const set = (axis: number, mm: number): Operation[] => {
    const target = param(axis);
    if (!target || target.type !== "length") return [];
    const scale = object.transform.scale[axis as 0 | 1 | 2] || 1;
    return [{ type: "set_option", objectId: object.id, option: target.key, value: Math.round(Math.min(target.max, Math.max(target.min, mm / scale))) }];
  };

  const out = AXES.flatMap(({ words: names, axis }) => {
    const dimension = dimensions.find((d) => d.axis === axis);
    if (!dimension) return [];
    const explicit = new RegExp(String.raw`${LENGTH}\s*(?:in\s+)?(?:${names})\b|\b(?:${names})\s*(?:of|to|at|:|=)?\s*${LENGTH}`).exec(text);
    const value = explicit && parseLength((explicit[1] ?? explicit[2])!, unit);
    if (value) return set(axis, value);
    if (/\b(wider|taller|deeper)\b/.exec(text)?.[1] && new RegExp(`\\b(${names})\\b`).test(text)) return set(axis, dimension.mm * 1.15);
    if (/\b(narrower|lower|shorter|shallower)\b/.test(text) && new RegExp(`\\b(${names})\\b`).test(text)) return set(axis, dimension.mm * 0.87);
    return [];
  });
  if (out.length) return out;

  const percent = /(\d{1,2})\s*%/.exec(text);
  const grow = /\b(larger|bigger|large|xl)\b/.test(text);
  const shrink = /\b(smaller|compact|small|mini)\b/.test(text);
  if (!grow && !shrink) return [];
  const change = percent ? Number(percent[1]) / 100 : 0.15;
  return dimensions.flatMap((d) => set(d.axis, d.mm * (grow ? 1 + change : 1 - change)));
}

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };

function optionOperations(text: string, object: TemplateObject): Operation[] {
  const template = getTemplate(object.source.templateId);
  return availableParams(template, object.source).flatMap<Operation>((param) => {
    const set = (value: number | string | boolean): Operation[] => [{ type: "set_option", objectId: object.id, option: param.key, value }];
    const noun = param.label.toLowerCase().replace(/s$/, "");
    if (param.type === "toggle") {
      if (!mentions(text, noun) && !mentions(text, param.key.replace(/s$/, ""))) return [];
      return set(!new RegExp(`\\b(no|without|remove|hide)\\b[^,.]*\\b(${noun}|${param.key.replace(/s$/, "")})`).test(text));
    }
    if (param.type === "choice") {
      const key = param.key.replace(/s$/, "");
      const about = mentions(text, noun) || mentions(text, key);
      if (about && new RegExp(`\\b(no|without|remove)\\b[^,.]*\\b(${noun}|${key})`).test(text) && param.options.some((o) => o.value === "none")) return set("none");
      const option = availableOptions(param, object.source).find((o) => o.value !== "none" && mentions(text, o.label));
      return option && (about || !["round", "straight"].includes(option.value)) ? set(option.value) : [];
    }
    if (param.type === "count") {
      const match = new RegExp(`\\b(\\d+|${Object.keys(NUMBER_WORDS).join("|")})\\b[- ]*(?:${param.key.replace(/s$/, "")}|${noun})`).exec(text);
      const value = match && (NUMBER_WORDS[match[1]!] ?? Number(match[1]));
      return value ? set(Math.min(param.max, Math.max(param.min, value))) : [];
    }
    return [];
  });
}

/** A few coherent directions built from the materials this product accepts. */
function alternatives(object: TemplateObject): Proposal["variants"] {
  const template = getTemplate(object.source.templateId);
  const slots = availableSlots(template, object.source);
  const directions: { name: string; prefer: [MaterialCategory, string, string][] }[] = [
    { name: "Warm natural", prefer: [["fabric", "linen", "Oat"], ["wood", "oak", "Natural"], ["leather", "aniline", "Sand"], ["stone", "limestone", "Limestone"], ["metal", "brass", "Aged"], ["glass", "clear", "Clear"], ["plastic", "matte", "Sand"]] },
    { name: "Dark and graphic", prefer: [["leather", "nappa", "Black"], ["fabric", "wool", "Graphite"], ["wood", "ash", "Black stained"], ["metal", "powder", "Black"], ["stone", "marble", "Black"], ["glass", "tinted", "Smoke"], ["plastic", "matte", "Black"]] },
    { name: "Cool contrast", prefer: [["fabric", "velvet", "Petrol"], ["metal", "steel", "Steel"], ["wood", "walnut", "Natural"], ["leather", "nappa", "Grey"], ["stone", "marble", "White"], ["glass", "frosted", "Frosted"], ["plastic", "matte", "Petrol"]] },
  ];
  return directions.map(({ name, prefer }) => ({
    name,
    operations: slots.flatMap<Operation>((slot) => {
      const categories = availableCategories(slot, object.source);
      const pick = prefer.find(([category]) => categories.includes(category));
      if (!pick) return [];
      const [category, variant, color] = pick;
      const swatch = VARIANTS[category].find((v) => v.id === variant)!.colors.find((c) => c.name === color)!;
      return [{ type: "set_material", objectId: object.id, slot: slot.key, category, variant, color: swatch.color }];
    }),
  }));
}

function describeProduct(objects: TemplateObject[], unit: LengthUnit, projectName: string): string {
  return objects
    .slice(0, 3)
    .map((object, i) => {
      const template = getTemplate(object.source.templateId);
      const materials = availableSlots(template, object.source).map((slot) => `${slot.label.toLowerCase()} in ${describeMaterial(object.source.slots[slot.key]!).toLowerCase()}`);
      const size = getDimensions(object).map((d) => `${formatLength(d.mm, unit)} ${d.label.toLowerCase()}`);
      const list = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : (items[0] ?? ""));
      return `${i === 0 ? projectName : object.name} is a ${template.noun} with ${list(materials)}. It measures ${list(size)}.`;
    })
    .join(" ");
}

const reply = (message: string, extra: Partial<Proposal> = {}): Proposal => ({ message, variants: [], description: null, ...extra });

export function proposeFromRules({ prompt, document, objectId, unit, projectName }: AssistantRequest): Proposal {
  const text = words(prompt);
  const templates = document.objects.filter(isTemplate);
  const object = templates.find((o) => o.id === objectId) ?? templates.find((o) => getTemplate(o.source.templateId).kind === "product") ?? templates[0];

  if (/\b(explain|what is|what are|what does|how does|meaning|difference)\b/.test(text)) {
    const entry = explain(text);
    return reply(entry ? `${entry.title}. ${entry.text}` : "Name a setting to have it explained, for example roughness, key light or level of detail.");
  }
  if (/\b(optimi[sz]e|performance|faster|lighter|mobile)\b/.test(text)) {
    return reply("These rendering settings load faster and move smoothly on phones. Materials and dimensions stay as they are.", {
      variants: [
        {
          name: "Faster rendering",
          operations: [
            { type: "set_rendering", setting: "lod", value: true },
            { type: "set_rendering", setting: "ambientOcclusion", value: false },
            { type: "set_rendering", setting: "maxTextureSize", value: 1024 },
            { type: "set_rendering", setting: "resolution", value: 1.5 },
          ],
        },
      ],
    });
  }
  if (!object) return reply("Add a product from the library first. Imported models have no configurable options to work with.");
  if (/\b(description|describe|copy|product text)\b/.test(text)) {
    return reply("A factual description of the current configuration.", { description: describeProduct(templates, unit, projectName) });
  }
  if (/\b(suggest|recommend|variants|alternatives|options|ideas|versions)\b/.test(text)) {
    return reply("Three directions using materials this product accepts.", { variants: alternatives(object) });
  }

  const operations = [...optionOperations(text, object), ...dimensionOperations(text, object, unit), ...materialOperations(text, object)];
  if (!operations.length) {
    const slots = availableSlots(getTemplate(object.source.templateId), object.source).map((slot) => slot.label.toLowerCase());
    return reply(`Nothing in that request matches an option of ${object.name}. Mention a material, colour or size, for example for ${slots.slice(0, 2).join(" or ")}.`);
  }
  const name = prompt.trim().replace(/^(please\s+)?(create|make|give me|show)\s+(me\s+)?(a|an|the)?\s*/i, "").replace(/[.!]+$/, "").slice(0, 60);
  return reply(`Changes for ${object.name}, matched from your request.`, { variants: [{ name: name.charAt(0).toUpperCase() + name.slice(1) || "Proposal", operations }] });
}
