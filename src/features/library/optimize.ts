import type { ModelStats } from "@/server/services/library";
import { ModelFileError } from "./read-model";

export interface OptimizeOptions {
  /** Share of triangles to keep. 1 keeps them all. */
  detail: 1 | 0.5 | 0.25;
  textureSize: 512 | 1024 | 2048 | 4096;
}

/** Shrinks a GLB in the browser: removes duplicates, simplifies meshes, converts images to WebP and compresses geometry with Meshopt. */
export async function optimizeGlb(input: Uint8Array, { detail, textureSize }: OptimizeOptions): Promise<{ glb: Uint8Array; triangles: number }> {
  const [{ WebIO }, { ALL_EXTENSIONS }, functions, { MeshoptDecoder }, { MeshoptEncoder }, { MeshoptSimplifier }] = await Promise.all([
    import("@gltf-transform/core"),
    import("@gltf-transform/extensions"),
    import("@gltf-transform/functions"),
    import("meshoptimizer/decoder"),
    import("meshoptimizer/encoder"),
    import("meshoptimizer/simplifier"),
  ]);
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const io = new WebIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
  let document;
  try {
    document = await io.readBinary(input);
  } catch {
    throw new ModelFileError("This model is already compressed in a way that cannot be optimised further.");
  }
  const { dedup, prune, weld, simplify, textureCompress, meshopt } = functions;
  await document.transform(
    dedup(),
    weld(),
    ...(detail < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio: detail, error: 0.004 })] : []),
    prune(),
    textureCompress({ targetFormat: "webp", resize: [textureSize, textureSize], quality: 85 }),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );
  const triangles = document
    .getRoot()
    .listMeshes()
    .flatMap((mesh) => mesh.listPrimitives())
    .reduce((sum, primitive) => sum + (primitive.getIndices()?.getCount() ?? primitive.getAttribute("POSITION")?.getCount() ?? 0) / 3, 0);
  return { glb: await io.writeBinary(document), triangles: Math.round(triangles) };
}

export const statsAfter = (stats: ModelStats, triangles: number): ModelStats => ({ ...stats, triangles });
