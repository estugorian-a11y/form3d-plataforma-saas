import { LoadingManager, Mesh, MeshStandardMaterial, type Material, type MeshPhongMaterial, type Object3D } from "three";
import { MODEL_EXTENSIONS } from "./accept";
import { ModelFileError } from "./read-model-error";
import { flatten, type LoadedModel } from "../scene/render/load-model";


export interface ReadModel {
  /** File name without extension. */
  name: string;
  format: string;
  glb: Uint8Array;
  model: LoadedModel;
  /** What one unit in the file most likely means. The person can correct it. */
  unit: "mm" | "cm" | "m";
}

const extension = (name: string) => name.slice(name.lastIndexOf(".")).toLowerCase();
const basename = (path: string) => decodeURIComponent(path).split(/[\\/]/).at(-1)!.toLowerCase();

const findMain = (files: File[]) => MODEL_EXTENSIONS.map((ext) => files.find((file) => extension(file.name) === ext)).find((file) => file !== undefined);

/** Resolves references between dropped files, such as a .gltf and its .bin and textures, without touching the network. */
function localManager(files: File[]) {
  const urls = new Map(files.map((file) => [file.name.toLowerCase(), URL.createObjectURL(file)]));
  const missing = new Set<string>();
  const manager = new LoadingManager();
  const own = new Set(urls.values());
  manager.setURLModifier((url) => {
    if (own.has(url) || url.startsWith("data:")) return url;
    // Loaders resolve "body.bin" against the address of the main file, so only the last segment is meaningful.
    const local = urls.get(basename(url));
    if (local) return local;
    // Images stored inside a GLB get a blob address of their own.
    if (url.startsWith("blob:") && /[0-9a-f-]{36}$/.test(url)) return url;
    missing.add(basename(url));
    // An address that fails to decode, so nothing outside the dropped files is ever requested.
    return "data:,";
  });
  return { manager, urls, missing, release: () => urls.forEach((url) => URL.revokeObjectURL(url)) };
}

/** OBJ and FBX use an older shading model. This maps it to the physically based one everything else uses. */
function modernise(root: Object3D): void {
  const converted = new Map<Material, MeshStandardMaterial>();
  const convert = (material: Material) => {
    if (material instanceof MeshStandardMaterial) return material;
    let result = converted.get(material);
    if (!result) {
      const old = material as MeshPhongMaterial;
      result = new MeshStandardMaterial({
        name: old.name,
        color: old.color,
        map: old.map ?? null,
        normalMap: old.normalMap ?? null,
        opacity: old.opacity,
        transparent: old.transparent,
        roughness: old.shininess === undefined ? 0.7 : Math.min(1, Math.max(0.05, 1 - Math.sqrt(old.shininess / 100) * 0.7)),
        metalness: 0,
      });
      converted.set(material, result);
    }
    return result;
  };
  root.traverse((node) => {
    if (node instanceof Mesh) node.material = Array.isArray(node.material) ? node.material.map(convert) : convert(node.material as Material);
  });
}

async function exportGlb(root: Object3D): Promise<Uint8Array> {
  const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
  const result = await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: false });
  return new Uint8Array(result as ArrayBuffer);
}

async function parse(main: File, files: File[]): Promise<Omit<ReadModel, "name" | "format">> {
  const format = extension(main.name);
  const { manager, urls, missing, release } = localManager(files);
  const assertComplete = () => {
    if (missing.size) throw new ModelFileError(`This file needs ${[...missing].slice(0, 3).join(", ")}. Select it together with those files.`);
  };
  try {
    const url = urls.get(main.name.toLowerCase())!;
    if (format === ".glb" || format === ".gltf") {
      const [{ GLTFLoader }, { DRACOLoader }, { MeshoptDecoder }] = await Promise.all([
        import("three/examples/jsm/loaders/GLTFLoader.js"),
        import("three/examples/jsm/loaders/DRACOLoader.js"),
        import("three/examples/jsm/libs/meshopt_decoder.module.js"),
      ]);
      const loader = new GLTFLoader(manager).setDRACOLoader(new DRACOLoader().setDecoderPath("/decoders/draco/")).setMeshoptDecoder(MeshoptDecoder);
      const { scene } = await loader.loadAsync(url);
      assertComplete();
      const model = flatten(scene);
      const glb = format === ".glb" ? new Uint8Array(await main.arrayBuffer()) : await exportGlb(scene);
      return { model, glb, unit: "m" };
    }

    let root: Object3D;
    let unit: ReadModel["unit"] = "mm";
    if (format === ".obj") {
      const { OBJLoader } = await import("three/examples/jsm/loaders/OBJLoader.js");
      const loader = new OBJLoader(manager);
      const mtl = files.find((file) => extension(file.name) === ".mtl");
      if (mtl) {
        const { MTLLoader } = await import("three/examples/jsm/loaders/MTLLoader.js");
        const materials = new MTLLoader(manager).parse(await mtl.text(), "");
        materials.preload();
        loader.setMaterials(materials);
      }
      root = loader.parse(await main.text());
    } else {
      const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js");
      root = await new FBXLoader(manager).loadAsync(url);
      unit = "cm";
    }
    modernise(root);
    const model = flatten(root);
    if (format === ".obj") {
      // OBJ has no unit. Guess from the size: few products are larger than 20 m or smaller than 2 cm.
      const largest = Math.max(...model.size) / 1000;
      unit = largest < 20 ? "m" : largest < 400 ? "cm" : "mm";
    }
    return { model, glb: await exportGlb(root), unit };
  } catch (error) {
    // A missing file is a more useful explanation than whatever the loader stumbled over because of it.
    assertComplete();
    throw error;
  } finally {
    release();
  }
}

/** Reads dropped files into one binary glTF, the only format stored and rendered. */
export async function readModelFiles(files: File[]): Promise<ReadModel> {
  const main = findMain(files);
  if (!main) throw new ModelFileError("Use a GLB, glTF, OBJ or FBX file.");
  try {
    const parsed = await parse(main, files);
    return { ...parsed, name: main.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Model", format: extension(main.name).slice(1) };
  } catch (error) {
    if (error instanceof ModelFileError) throw error;
    throw new ModelFileError(error instanceof Error && error.message.startsWith("This model") ? error.message : `Unable to read ${main.name}. The file may be damaged or use features that are not supported.`);
  }
}
