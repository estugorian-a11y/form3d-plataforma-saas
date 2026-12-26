import type { MaterialSpec } from "../materials/spec";
import { normalizeSelection } from "../rules";
import { getTemplate } from "../templates";
import type { ParamValue } from "../templates/types";
import { newId } from "./create";
import type { ObjectSource, PartOverride, SceneDocument, SceneObject } from "./schema";

/**
 * Edits to a scene document. Every function mutates the document it receives: call them inside Immer's `produce`,
 * which keeps the previous value intact for undo.
 */

export const findObject = (doc: SceneDocument, id: string) => doc.objects.find((object) => object.id === id);

export const childrenOf = (doc: SceneDocument, id: string | null) => doc.objects.filter((object) => object.parentId === id);

export function descendantIds(doc: SceneDocument, id: string): string[] {
  return childrenOf(doc, id).flatMap((child) => [child.id, ...descendantIds(doc, child.id)]);
}

/** Drops ids whose ancestor is also in the list, so an edit is not applied twice. */
export function topLevelIds(doc: SceneDocument, ids: string[]): string[] {
  const nested = new Set(ids.flatMap((id) => descendantIds(doc, id)));
  return ids.filter((id) => !nested.has(id));
}

export function isLocked(doc: SceneDocument, id: string): boolean {
  for (let object = findObject(doc, id); object; object = object.parentId ? findObject(doc, object.parentId) : undefined) {
    if (object.locked) return true;
  }
  return false;
}

export function uniqueName(doc: SceneDocument, name: string): string {
  const taken = new Set(doc.objects.map((object) => object.name));
  if (!taken.has(name)) return name;
  const stem = name.replace(/ \d+$/, "");
  for (let i = 2; ; i++) if (!taken.has(`${stem} ${i}`)) return `${stem} ${i}`;
}

export function addObject(doc: SceneDocument, object: SceneObject): void {
  doc.objects.push({ ...object, name: uniqueName(doc, object.name) });
}

export function removeObjects(doc: SceneDocument, ids: string[]): void {
  const doomed = new Set(ids.filter((id) => !isLocked(doc, id)).flatMap((id) => [id, ...descendantIds(doc, id)]));
  doc.objects = doc.objects.filter((object) => !doomed.has(object.id));
}

/** Copies objects with their children and returns the ids of the new top-level copies. */
export function duplicateObjects(doc: SceneDocument, ids: string[], offset = 0): string[] {
  return topLevelIds(doc, ids).flatMap((id) => {
    const original = findObject(doc, id);
    if (!original) return [];
    const family = [original, ...descendantIds(doc, id).map((childId) => findObject(doc, childId)!)];
    const renamed = new Map(family.map((object) => [object.id, newId()]));
    for (const object of family) {
      const copy = JSON.parse(JSON.stringify(object)) as SceneObject;
      copy.id = renamed.get(object.id)!;
      copy.locked = false;
      if (object === original) {
        copy.name = uniqueName(doc, object.name);
        copy.transform.position[0] += offset;
      } else {
        copy.parentId = renamed.get(object.parentId!)!;
      }
      doc.objects.push(copy);
    }
    return [renamed.get(id)!];
  });
}

export function setParam(object: SceneObject, key: string, value: ParamValue): void {
  if (object.source.type !== "template") return;
  const template = getTemplate(object.source.templateId);
  const params = { ...object.source.params, [key]: value };
  Object.assign(object.source, normalizeSelection(template, { params, slots: object.source.slots }));
}

/** Sets the material of a slot and clears overrides on the parts it covers, so the choice is always visible. */
export function setSlotMaterial(object: SceneObject, slot: string, material: MaterialSpec): void {
  if (object.source.type !== "template") return;
  const template = getTemplate(object.source.templateId);
  const slots = { ...object.source.slots, [slot]: material };
  Object.assign(object.source, normalizeSelection(template, { params: object.source.params, slots }));
  for (const part of template.build(object.source.params)) {
    if (part.meshes.some((mesh) => mesh.slot === slot)) updatePart(object, part.key, { material: undefined });
  }
}

export function updatePart(object: SceneObject, key: string, patch: Partial<PartOverride>): void {
  const next = { ...object.parts[key], ...patch };
  for (const field of Object.keys(next) as (keyof PartOverride)[]) if (next[field] === undefined) delete next[field];
  if (Object.keys(next).length) object.parts[key] = next;
  else delete object.parts[key];
}

/** Swaps what an object is made of, keeping its place in the scene. Part edits only survive a new version of the same model. */
export function replaceSource(object: SceneObject, source: ObjectSource): void {
  const sameModel = object.source.type === "model" && source.type === "model" && object.source.modelId === source.modelId;
  object.source = source;
  object.transform.scale = [1, 1, 1];
  if (!sameModel) object.parts = {};
}

/** Parts of a template object. Imported models only know theirs once loaded. */
export function templateParts(object: SceneObject) {
  if (object.source.type !== "template") return [];
  return getTemplate(object.source.templateId).build(object.source.params);
}
