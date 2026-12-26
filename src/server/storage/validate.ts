import "server-only";
import { AppError } from "@/lib/result";
import type { StorageDriver } from "./types";

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const GLB_TYPE = "model/gltf-binary";

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) => signature.every((byte, i) => bytes[offset + i] === byte);

/** Identifies an image by its content. The declared type and file name are never trusted. */
export function detectImage(bytes: Uint8Array): (typeof IMAGE_TYPES)[number] | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

const SUPPORTED_EXTENSIONS = new Set([
  "KHR_draco_mesh_compression",
  "KHR_mesh_quantization",
  "KHR_texture_transform",
  "KHR_lights_punctual",
  "EXT_meshopt_compression",
  "EXT_texture_webp",
  "KHR_materials_unlit",
  "KHR_materials_clearcoat",
  "KHR_materials_emissive_strength",
  "KHR_materials_ior",
  "KHR_materials_iridescence",
  "KHR_materials_sheen",
  "KHR_materials_specular",
  "KHR_materials_transmission",
  "KHR_materials_volume",
  "KHR_materials_anisotropy",
  "KHR_materials_dispersion",
]);

const MAX_JSON = 32 * 1024 * 1024;
const invalid = (reason: string) => new AppError("VALIDATION", `Unable to use this model. ${reason}`);

interface GltfJson {
  asset?: { version?: string };
  meshes?: unknown[];
  extensionsRequired?: string[];
  buffers?: { uri?: string }[];
  images?: { uri?: string }[];
}

/** Checks the container and its manifest without reading the geometry. External references are refused: a viewer must never fetch them. */
export async function validateGlb(driver: Pick<StorageDriver, "readRange">, key: string, size: number): Promise<void> {
  const header = await driver.readRange(key, 0, 20);
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  if (header.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) throw invalid("The file is not a binary glTF.");
  if (view.getUint32(4, true) !== 2) throw invalid("Only glTF 2.0 is supported.");
  if (view.getUint32(8, true) !== size) throw invalid("The file is incomplete.");
  const jsonLength = view.getUint32(12, true);
  if (view.getUint32(16, true) !== 0x4e4f534a || jsonLength > MAX_JSON || 20 + jsonLength > size) throw invalid("The file is damaged.");

  let gltf: GltfJson;
  try {
    gltf = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await driver.readRange(key, 20, jsonLength))) as GltfJson;
  } catch {
    throw invalid("The file is damaged.");
  }
  if (!gltf.asset?.version?.startsWith("2")) throw invalid("Only glTF 2.0 is supported.");
  if (!Array.isArray(gltf.meshes) || gltf.meshes.length === 0) throw invalid("It contains no geometry.");
  const external = [...(gltf.buffers ?? []), ...(gltf.images ?? [])].some(({ uri }) => uri !== undefined && !uri.startsWith("data:"));
  if (external) throw invalid("It refers to files outside itself.");
  const unknown = (gltf.extensionsRequired ?? []).filter((name) => !SUPPORTED_EXTENSIONS.has(name));
  if (unknown.length) throw invalid(`It requires ${unknown.join(", ")}, which is not supported.`);
}
