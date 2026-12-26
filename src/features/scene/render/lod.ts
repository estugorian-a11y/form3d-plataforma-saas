import { BufferAttribute, BufferGeometry } from "three";

export interface Level {
  geometry: BufferGeometry;
  /** Used while the object's angular size is below this value. */
  coverage: number;
}

const TARGETS = [
  { ratio: 0.12, coverage: 0.03 },
  { ratio: 0.4, coverage: 0.08 },
];

const cache = new WeakMap<BufferGeometry, Promise<Level[]>>();

/** Simplified versions of a mesh that share its vertices and only differ in their index. */
export function buildLevels(source: BufferGeometry): Promise<Level[]> {
  let pending = cache.get(source);
  if (!pending) cache.set(source, (pending = simplify(source)));
  return pending;
}

async function simplify(source: BufferGeometry): Promise<Level[]> {
  const index = source.index;
  const position = source.getAttribute("position");
  if (!index || !position || !(position.array instanceof Float32Array) || position.itemSize !== 3 || "isInterleavedBufferAttribute" in position) return [];
  const { MeshoptSimplifier } = await import("meshoptimizer/simplifier");
  await MeshoptSimplifier.ready;
  const indices = new Uint32Array(index.array);
  return TARGETS.map(({ ratio, coverage }) => {
    const target = Math.floor((indices.length * ratio) / 3) * 3;
    const [simplified] = MeshoptSimplifier.simplify(indices, position.array as Float32Array, 3, target, 0.02);
    const geometry = new BufferGeometry();
    for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
    geometry.setIndex(new BufferAttribute(simplified, 1));
    geometry.boundingSphere = source.boundingSphere;
    return { geometry, coverage };
  });
}
