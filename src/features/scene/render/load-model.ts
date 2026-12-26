import { Box3, Matrix4, Mesh, Vector3, type BufferGeometry, type Material } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { ModelPart } from "./context";

export interface LoadedPart extends ModelPart {
  geometry: BufferGeometry;
  material: Material | Material[];
  /** Placement relative to the model's origin, which is the centre of its footprint. */
  matrix: Matrix4;
  triangles: number;
}

export interface LoadedModel {
  parts: LoadedPart[];
  /** Bounding box in millimetres. */
  size: [number, number, number];
  triangles: number;
}

let loader: GLTFLoader | null = null;

function getLoader(): GLTFLoader {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setDRACOLoader(new DRACOLoader().setDecoderPath("/decoders/draco/"));
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

const triangleCount = (geometry: BufferGeometry) =>
  Math.floor((geometry.index ? geometry.index.count : (geometry.getAttribute("position")?.count ?? 0)) / 3);

/** Flattens a scene graph into selectable parts, resting on the ground and centred on the origin. */
export function flatten(root: import("three").Object3D): LoadedModel {
  root.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(root, true);
  if (bounds.isEmpty()) throw new Error("This model contains no visible geometry.");
  const centre = bounds.getCenter(new Vector3());
  const toOrigin = new Matrix4().makeTranslation(-centre.x, -bounds.min.y, -centre.z);
  const parts: LoadedPart[] = [];
  const names = new Map<string, number>();

  const visit = (node: import("three").Object3D, path: string, inherited: string) => {
    const label = node.name.replaceAll("_", " ").trim() || inherited;
    if (node instanceof Mesh) {
      const base = label || "Component";
      const seen = names.get(base) ?? 0;
      names.set(base, seen + 1);
      const geometry = node.geometry as BufferGeometry;
      parts.push({
        key: path,
        name: seen ? `${base} ${seen + 1}` : base,
        geometry,
        material: node.material as Material | Material[],
        matrix: toOrigin.clone().multiply(node.matrixWorld),
        triangles: triangleCount(geometry),
      });
    }
    node.children.forEach((child, i) => visit(child, path ? `${path}/${i}` : String(i), label));
  };
  visit(root, "", "");

  const size = bounds.getSize(new Vector3()).multiplyScalar(1000);
  return {
    parts,
    size: [size.x, size.y, size.z].map((v) => Math.round(v * 100) / 100) as [number, number, number],
    triangles: parts.reduce((sum, part) => sum + part.triangles, 0),
  };
}

const cache = new Map<string, Promise<LoadedModel>>();

export function loadModel(url: string): Promise<LoadedModel> {
  let pending = cache.get(url);
  if (!pending) {
    pending = getLoader()
      .loadAsync(url)
      .then((gltf) => flatten(gltf.scene));
    // Failed loads are retried on the next attempt.
    pending.catch(() => cache.delete(url));
    cache.set(url, pending);
  }
  return pending;
}
