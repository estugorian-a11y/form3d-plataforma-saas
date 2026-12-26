import { describeMaterial, findVariant } from "../materials/library";
import type { MaterialSpec } from "../materials/spec";
import { availableParams, availableSlots } from "../rules";
import { getTemplate } from "../templates";
import { formatLength, type LengthUnit } from "../units";
import { getDimensions } from "./dimensions";
import type { SceneDocument, SceneObject } from "./schema";

export type AttributeGroup = "Dimensions" | "Options" | "Materials" | "Components" | "Placement" | "Scene";

export interface Attribute {
  /** Stable across documents, so two of them can be compared. */
  key: string;
  object: string;
  group: AttributeGroup;
  label: string;
  value: string;
  color?: string;
}

const materialAttribute = (key: string, object: string, label: string, spec: MaterialSpec): Attribute => {
  const usualScale = findVariant(spec.category, spec.variant)?.spec.textureScale ?? 1;
  const extras = [
    spec.textureScale !== usualScale && `scale ${spec.textureScale}`,
    spec.mapAssetId && "custom texture",
    spec.normalMapAssetId && "custom normal map",
  ].filter(Boolean);
  return {
    key,
    object,
    group: "Materials",
    label,
    value: [describeMaterial(spec), ...extras].join(", "),
    color: spec.color,
  };
};

function describeObject(object: SceneObject, unit: LengthUnit): Attribute[] {
  const out: Attribute[] = [];
  const add = (key: string, group: AttributeGroup, label: string, value: string) =>
    out.push({ key: `${object.id}:${key}`, object: object.name, group, label, value });

  for (const d of getDimensions(object)) add(`dim:${d.axis}`, "Dimensions", d.label, formatLength(d.mm, unit));

  if (object.source.type === "template") {
    const template = getTemplate(object.source.templateId);
    for (const param of availableParams(template, object.source)) {
      const value = object.source.params[param.key];
      if (param.type === "length") {
        if (param.axis === undefined) add(`param:${param.key}`, "Dimensions", param.label, formatLength(value as number, unit));
      } else if (param.type === "choice") {
        add(`param:${param.key}`, "Options", param.label, param.options.find((o) => o.value === value)?.label ?? String(value));
      } else {
        add(`param:${param.key}`, "Options", param.label, param.type === "toggle" ? (value ? "Yes" : "No") : String(value));
      }
    }
    for (const slot of availableSlots(template, object.source)) {
      out.push(materialAttribute(`${object.id}:slot:${slot.key}`, object.name, slot.label, object.source.slots[slot.key]!));
    }
  }
  if (object.source.type === "model") add("source", "Components", "Model file", `Version ${object.source.versionId.slice(-6)}`);

  const partNames = new Map(
    object.source.type === "template"
      ? getTemplate(object.source.templateId)
          .build(object.source.params)
          .map((part) => [part.key, part.name])
      : [],
  );
  for (const [key, part] of Object.entries(object.parts)) {
    // Overrides for components the current options do not include have no effect.
    if (object.source.type === "template" && !partNames.has(key)) continue;
    const label = part.name ?? partNames.get(key) ?? key.split("/").at(-1)!;
    if (part.material) out.push(materialAttribute(`${object.id}:part:${key}:material`, object.name, `${label} material`, part.material));
    if (part.hidden) add(`part:${key}:hidden`, "Components", label, "Hidden");
    if (part.transform) add(`part:${key}:transform`, "Placement", `${label} position`, "Adjusted");
  }
  if (!object.visible) add("visible", "Components", object.name, "Hidden");
  const { position, rotation } = object.transform;
  if (position.some(Boolean)) add("position", "Placement", "Position", position.map((v) => formatLength(v, unit)).join(", "));
  if (rotation.some(Boolean)) add("rotation", "Placement", "Rotation", rotation.map((v) => `${Math.round(v * 10) / 10}°`).join(", "));
  return out;
}

export function describeDocument(doc: SceneDocument, unit: LengthUnit): Attribute[] {
  const { lighting, rendering } = doc;
  const scene = (key: string, label: string, value: string, color?: string): Attribute => ({
    key: `scene:${key}`,
    object: "Scene",
    group: "Scene",
    label,
    value,
    color,
  });
  return [
    ...doc.objects.flatMap((object) => describeObject(object, unit)),
    scene("environment", "Environment", lighting.environment),
    scene("environmentIntensity", "Environment intensity", String(lighting.environmentIntensity)),
    scene("key", "Key light", String(lighting.keyIntensity)),
    scene("keyAngle", "Key light angle", `${lighting.keyAngle}°`),
    scene("fill", "Fill light", String(lighting.fillIntensity)),
    scene("background", "Background", lighting.background, lighting.background),
    scene("shadows", "Shadows", lighting.shadows ? lighting.shadowQuality : "off"),
    scene("ao", "Ambient occlusion", rendering.ambientOcclusion ? "on" : "off"),
  ];
}

/** Human-readable differences, for version history. */
export function describeChanges(before: SceneDocument, after: SceneDocument, unit: LengthUnit): string[] {
  const changes: string[] = [];
  const oldObjects = new Map(before.objects.map((o) => [o.id, o]));
  const newObjects = new Map(after.objects.map((o) => [o.id, o]));
  for (const [id, object] of newObjects) if (!oldObjects.has(id)) changes.push(`Added ${object.name}`);
  for (const [id, object] of oldObjects) if (!newObjects.has(id)) changes.push(`Removed ${object.name}`);
  for (const [id, object] of newObjects) {
    const old = oldObjects.get(id);
    if (old && old.name !== object.name) changes.push(`Renamed ${old.name} to ${object.name}`);
    if (old && old.source.type === "template" && object.source.type === "template" && old.source.templateId !== object.source.templateId) {
      changes.push(`Replaced ${old.name}`);
    }
  }

  const index = (doc: SceneDocument) => new Map(describeDocument(doc, unit).map((a) => [a.key, a]));
  const a = index(before);
  const b = index(after);
  const several = after.objects.length > 1;
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const objectId = key.split(":")[0]!;
    if (objectId !== "scene" && (!oldObjects.has(objectId) || !newObjects.has(objectId))) continue;
    const from = a.get(key);
    const to = b.get(key);
    if (from?.value === to?.value) continue;
    const { label, object } = (to ?? from)!;
    const prefix = several && objectId !== "scene" ? `${object}: ` : "";
    if (label === "Position" || label === "Rotation") changes.push(`${prefix}${label} changed`);
    else if (from && to) changes.push(`${prefix}${label} ${from.value} → ${to.value}`);
    else if (to) changes.push(`${prefix}${label} set to ${to.value}`);
    else changes.push(`${prefix}${label} reset`);
  }
  return changes;
}
