import { findObject, isLocked } from "../scene/document/operations";
import type { SceneDocument } from "../scene/document/schema";
import type { Selection } from "./store";

/**
 * What a click on a component selects. The first click takes the outermost group; each further click on the
 * same thing goes one level deeper, ending at the component. With shift, whole objects are added or removed.
 */
export function pick(document: SceneDocument, selection: Selection, objectId: string, partKey: string, additive: boolean): Selection {
  const chain: string[] = [];
  for (let object = findObject(document, objectId); object; object = object.parentId ? findObject(document, object.parentId) : undefined) chain.unshift(object.id);
  if (!chain.length || isLocked(document, objectId)) return selection;

  if (additive) {
    const target = chain.find((id) => selection.objectIds.includes(id)) ?? chain[0]!;
    const objectIds = selection.objectIds.includes(target) ? selection.objectIds.filter((id) => id !== target) : [...selection.objectIds, target];
    return { objectIds, part: null };
  }

  const inPart = selection.part?.objectId === objectId;
  if (inPart) return { objectIds: [objectId], part: { objectId, key: partKey } };
  const depth = selection.objectIds.length === 1 ? chain.indexOf(selection.objectIds[0]!) : -1;
  if (depth === chain.length - 1) return { objectIds: [objectId], part: { objectId, key: partKey } };
  return { objectIds: [chain[depth + 1]!], part: null };
}
