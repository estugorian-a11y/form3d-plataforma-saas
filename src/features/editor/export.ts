import { Mesh, MeshPhysicalMaterial, type Object3D } from "three";

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name.replace(/[\\/:*?"<>|]+/g, "-");
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Writes the current scene as a binary glTF, with its materials and hidden parts left out. */
export async function exportScene(scene: Object3D): Promise<Blob> {
  const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
  const copy = scene.clone(true);
  copy.traverse((node) => {
    node.userData = {};
    if (!(node instanceof Mesh)) return;
    const material: unknown = node.material;
    if (!(material instanceof MeshPhysicalMaterial)) return;
    const plain = material.clone();
    // Computed patterns are raw pixel data, which image formats inside glTF cannot hold. The surface values are kept.
    for (const slot of ["map", "normalMap"] as const) {
      const image: unknown = plain[slot]?.image;
      if (image && typeof image === "object" && "data" in image) plain[slot] = null;
    }
    node.material = plain;
  });
  const result = await new GLTFExporter().parseAsync(copy, { binary: true, onlyVisible: true });
  return new Blob([result as ArrayBuffer], { type: "model/gltf-binary" });
}
