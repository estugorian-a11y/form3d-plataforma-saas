import type { SceneDocument } from "./schema";

/** Every stored file and library model a document depends on. */
export function collectReferences(doc: SceneDocument): { assetIds: string[]; modelIds: string[] } {
  const assetIds = new Set<string>();
  const modelIds = new Set<string>();
  for (const { source, parts } of doc.objects) {
    if (source.type === "model") {
      assetIds.add(source.assetId);
      modelIds.add(source.modelId);
    }
    const materials = [
      ...(source.type === "template" ? Object.values(source.slots) : []),
      ...Object.values(parts).flatMap((part) => (part.material ? [part.material] : [])),
    ];
    for (const { mapAssetId, normalMapAssetId } of materials) {
      if (mapAssetId) assetIds.add(mapAssetId);
      if (normalMapAssetId) assetIds.add(normalMapAssetId);
    }
  }
  return { assetIds: [...assetIds], modelIds: [...modelIds] };
}
