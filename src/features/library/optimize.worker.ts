import { WebIO, type Document } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, simplify, textureCompress, weld } from "@gltf-transform/functions";
import { MeshoptDecoder } from "meshoptimizer/decoder";
import { MeshoptEncoder } from "meshoptimizer/encoder";
import { MeshoptSimplifier } from "meshoptimizer/simplifier";

export interface OptimizeOptions {
  /** Share of triangles to keep. 1 keeps them all. */
  detail: 1 | 0.5 | 0.25;
  textureSize: 512 | 1024 | 2048 | 4096;
}

export type OptimizeReply = { ok: true; glb: Uint8Array; triangles: number } | { ok: false; unsupported: boolean; message: string };

/** Removes duplicates, simplifies meshes, converts images to WebP and compresses geometry with Meshopt. */
async function optimize(input: Uint8Array, { detail, textureSize }: OptimizeOptions): Promise<OptimizeReply> {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const io = new WebIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
  let document: Document;
  try {
    document = await io.readBinary(input);
  } catch (error) {
    return { ok: false, unsupported: true, message: String(error) };
  }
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
  return { ok: true, glb: await io.writeBinary(document), triangles: Math.round(triangles) };
}

self.onmessage = async ({ data }: MessageEvent<{ input: Uint8Array; options: OptimizeOptions }>) => {
  try {
    self.postMessage(await optimize(data.input, data.options));
  } catch (error) {
    self.postMessage({ ok: false, unsupported: false, message: String(error) } satisfies OptimizeReply);
  }
};
