import { Matrix4 } from "three";
import { createGroup } from "./create";
import { childrenOf, descendantIds, findObject, topLevelIds, uniqueName } from "./operations";
import type { SceneDocument } from "./schema";
import { fromMatrix, reparent, worldMatrix } from "./transform";

// Kept apart from the other operations because it needs matrix math from Three.js, which the configurator can do without.

export function groupObjects(doc: SceneDocument, ids: string[]): string | null {
  const members = topLevelIds(doc, ids)
    .map((id) => findObject(doc, id))
    .filter((object) => object !== undefined);
  if (!members.length) return null;
  const shared = members.every((object) => object.parentId === members[0]!.parentId) ? members[0]!.parentId : null;
  const group = createGroup(uniqueName(doc, "Group"));
  group.parentId = shared;
  const parentInverse = worldMatrix(doc, shared).invert();
  const centre = [0, 0, 0] as [number, number, number];
  for (const object of members) {
    const local = fromMatrix(new Matrix4().multiplyMatrices(parentInverse, worldMatrix(doc, object.id)));
    centre[0] += local.position[0] / members.length;
    centre[2] += local.position[2] / members.length;
  }
  group.transform.position = centre;
  doc.objects.splice(doc.objects.indexOf(members[0]!), 0, group);
  for (const object of members) reparent(doc, object, group.id);
  return group.id;
}

export function ungroup(doc: SceneDocument, id: string): string[] {
  const group = findObject(doc, id);
  if (group?.source.type !== "group") return [];
  const children = childrenOf(doc, id);
  for (const child of children) reparent(doc, child, group.parentId);
  doc.objects = doc.objects.filter((object) => object.id !== id);
  return children.map((child) => child.id);
}

/** Moves an object into a group, or to the top level. Refuses to nest a group inside itself. */
export function moveInto(doc: SceneDocument, id: string, parentId: string | null): void {
  const object = findObject(doc, id);
  if (!object || object.parentId === parentId || id === parentId) return;
  if (parentId && (findObject(doc, parentId)?.source.type !== "group" || descendantIds(doc, id).includes(parentId))) return;
  reparent(doc, object, parentId);
}
