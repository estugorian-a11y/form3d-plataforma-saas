const JSON_CHUNK = 0x4e4f534a;
const MAGIC = 0x46546c67;

interface Manifest {
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: object[];
}

/** Rewrites a GLB so that everything in it is `factor` times larger. Geometry, compression and extensions stay untouched. */
export function scaleGlb(input: Uint8Array, factor: number): Uint8Array {
  if (factor === 1) return input;
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  if (view.getUint32(0, true) !== MAGIC || view.getUint32(16, true) !== JSON_CHUNK) throw new Error("Not a binary glTF file.");
  const length = view.getUint32(12, true);
  const manifest = JSON.parse(new TextDecoder().decode(input.subarray(20, 20 + length))) as Manifest;
  manifest.nodes ??= [];
  for (const scene of manifest.scenes ?? []) {
    if (!scene.nodes?.length) continue;
    manifest.nodes.push({ name: "Unit scale", scale: [factor, factor, factor], children: scene.nodes });
    scene.nodes = [manifest.nodes.length - 1];
  }
  const text = new TextEncoder().encode(JSON.stringify(manifest));
  const padded = Math.ceil(text.byteLength / 4) * 4;
  const rest = input.subarray(20 + length);
  const output = new Uint8Array(20 + padded + rest.byteLength);
  const out = new DataView(output.buffer);
  out.setUint32(0, MAGIC, true);
  out.setUint32(4, 2, true);
  out.setUint32(8, output.byteLength, true);
  out.setUint32(12, padded, true);
  out.setUint32(16, JSON_CHUNK, true);
  output.fill(0x20, 20, 20 + padded);
  output.set(text, 20);
  output.set(rest, 20 + padded);
  return output;
}
