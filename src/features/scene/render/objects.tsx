"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Box3, MathUtils, MeshStandardMaterial, Vector3, type BufferGeometry, type Group, type Material, type Mesh, type MeshPhysicalMaterial } from "three";
import type { PartOverride, SceneDocument, SceneObject, Transform } from "../document/schema";
import type { MaterialSpec } from "../materials/spec";
import { getTemplate } from "../templates";
import type { MeshSpec, PartSpec, Vec3 } from "../templates/types";
import { useSceneContext } from "./context";
import { buildGeometry, MM } from "./geometry";
import { limitTexture } from "./limits";
import { loadModel, type LoadedModel, type LoadedPart } from "./load-model";
import { buildLevels, type Level } from "./lod";
import { useSpecMaterial } from "./material";

const ORIGIN: Vec3 = [0, 0, 0];
const metres = (v: Vec3): Vec3 => [v[0] * MM, v[1] * MM, v[2] * MM];
const radians = (v: Vec3): Vec3 => [MathUtils.degToRad(v[0]), MathUtils.degToRad(v[1]), MathUtils.degToRad(v[2])];

/** Stable handle on selection data for raycasts and gizmos. */
export interface PartUserData {
  objectId: string;
  partKey?: string;
  /** Rest position of a part's centre, in metres. Its transform is relative to this. */
  pivot?: Vec3;
}

/** Applies a part's own transform around its centre. */
function PartFrame({
  objectId,
  partKey,
  pivot,
  transform,
  children,
}: {
  objectId: string;
  partKey: string;
  pivot: Vec3;
  transform?: Transform;
  children: React.ReactNode;
}) {
  const { onPartPointer } = useSceneContext();
  const offset = transform ? metres(transform.position) : [0, 0, 0];
  const onClick = (event: ThreeEvent<MouseEvent>) => onPartPointer?.(objectId, partKey, event);
  return (
    <group
      userData={{ objectId, partKey, pivot } satisfies PartUserData}
      position={[pivot[0] + offset[0]!, pivot[1] + offset[1]!, pivot[2] + offset[2]!]}
      rotation={transform ? radians(transform.rotation) : [0, 0, 0]}
      scale={transform?.scale ?? [1, 1, 1]}
      onClick={onPartPointer ? onClick : undefined}
    >
      <group position={[-pivot[0], -pivot[1], -pivot[2]]}>{children}</group>
    </group>
  );
}

// ───────────── Parametric products ─────────────

function TemplateMesh({ mesh, geometry, spec }: { mesh: MeshSpec; geometry: BufferGeometry; spec: MaterialSpec }) {
  const material = useSpecMaterial(spec, true);
  const solid = spec.category !== "glass";
  return (
    <mesh
      geometry={geometry}
      material={material}
      // Always explicit: a mesh is reused when options change, and an absent value would leave the previous one in place.
      position={metres(mesh.position ?? ORIGIN)}
      rotation={radians(mesh.rotation ?? ORIGIN)}
      castShadow={solid}
      receiveShadow={solid}
    />
  );
}

const TemplatePart = memo(function TemplatePart({
  objectId,
  part,
  slots,
  override,
}: {
  objectId: string;
  part: PartSpec;
  slots: Record<string, MaterialSpec>;
  override?: PartOverride;
}) {
  const signature = JSON.stringify(part.meshes);
  const { geometries, pivot } = useMemo(() => {
    const meshes = JSON.parse(signature) as MeshSpec[];
    const shared = new Map<string, BufferGeometry>();
    const bounds = new Box3();
    const centre = new Vector3();
    const geometries = meshes.map((mesh) => {
      const key = JSON.stringify(mesh.geometry);
      let geometry = shared.get(key);
      if (!geometry) shared.set(key, (geometry = buildGeometry(mesh.geometry)));
      geometry.computeBoundingBox();
      geometry.boundingBox!.getCenter(centre);
      bounds.expandByPoint(centre.add(new Vector3(...metres(mesh.position ?? [0, 0, 0]))));
      return geometry;
    });
    bounds.getCenter(centre);
    return { geometries, pivot: centre.toArray() as Vec3 };
  }, [signature]);
  useEffect(() => () => geometries.forEach((geometry) => geometry.dispose()), [geometries]);

  if (override?.hidden) return null;
  return (
    <PartFrame objectId={objectId} partKey={part.key} pivot={pivot} transform={override?.transform}>
      {part.meshes.map((mesh, i) => (
        <TemplateMesh key={i} mesh={mesh} geometry={geometries[i]!} spec={override?.material ?? slots[mesh.slot]!} />
      ))}
    </PartFrame>
  );
});

function TemplateObject({ object }: { object: SceneObject }) {
  const source = object.source.type === "template" ? object.source : null;
  const parts = useMemo(() => (source ? getTemplate(source.templateId).build(source.params) : []), [source]);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => invalidate(), [parts, object.parts, invalidate]);
  if (!source) return null;
  return parts.map((part) => (
    <TemplatePart key={part.key} objectId={object.id} part={part} slots={source.slots} override={object.parts[part.key]} />
  ));
}

// ───────────── Imported models ─────────────

/** Reads the parts of a file's material that the inspector can edit. */
export function specFromMaterial(input: Material | Material[]): MaterialSpec {
  const material = Array.isArray(input) ? input[0] : input;
  const standard = material instanceof MeshStandardMaterial ? material : null;
  const physical = standard && "transmission" in standard ? (standard as MeshPhysicalMaterial) : null;
  return {
    category: physical?.transmission ? "glass" : standard && standard.metalness > 0.5 ? "metal" : "plastic",
    variant: "imported",
    name: material?.name.trim().slice(0, 80) || "Imported",
    color: `#${standard?.color.getHexString() ?? "cccccc"}`,
    roughness: standard?.roughness ?? 0.6,
    metalness: standard?.metalness ?? 0,
    opacity: physical?.transmission ? Math.max(0.05, Math.sqrt(1 - physical.transmission)) : Math.max(0.05, material?.opacity ?? 1),
    clearcoat: physical?.clearcoat ?? 0,
    sheen: physical?.sheen ?? 0,
    pattern: "none",
    textureScale: 1,
    normalStrength: 1,
    mapAssetId: null,
    normalMapAssetId: null,
  };
}

function OverriddenMaterial({ spec, onReady }: { spec: MaterialSpec; onReady: (material: Material | null) => void }) {
  const material = useSpecMaterial(spec, false);
  useEffect(() => {
    onReady(material);
    return () => onReady(null);
  }, [material, onReady]);
  return null;
}

const TEXTURE_SLOTS = ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap"] as const;

/** A private copy of the file's material that respects the texture limit and wireframe mode. */
function useImportedMaterial(source: Material | Material[]): Material | Material[] {
  const { maxTextureSize, wireframe } = useSceneContext();
  const result = useMemo(() => {
    const prepare = (original: Material) => {
      const copy = original.clone();
      if (copy instanceof MeshStandardMaterial) {
        copy.wireframe = wireframe;
        for (const slot of TEXTURE_SLOTS) {
          const texture = copy[slot];
          if (texture) copy[slot] = limitTexture(texture, maxTextureSize);
        }
      }
      return copy;
    };
    return Array.isArray(source) ? source.map(prepare) : prepare(source);
  }, [source, maxTextureSize, wireframe]);
  useEffect(() => () => [result].flat().forEach((material) => material.dispose()), [result]);
  return result;
}

const LOD_THRESHOLD = 12_000;

function ModelMesh({ part, override }: { part: LoadedPart; override?: PartOverride }) {
  const { lod } = useSceneContext();
  const imported = useImportedMaterial(part.material);
  const [custom, setCustom] = useState<Material | null>(null);
  const [levels, setLevels] = useState<Level[] | null>(null);
  const mesh = useRef<Mesh>(null);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (!lod || part.triangles < LOD_THRESHOLD) return;
    let active = true;
    buildLevels(part.geometry).then((result) => {
      if (active) setLevels(result);
    });
    return () => {
      active = false;
    };
  }, [lod, part]);

  const centre = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    const node = mesh.current;
    if (!node) return;
    if (!lod || !levels) {
      if (node.geometry !== part.geometry) node.geometry = part.geometry;
      return;
    }
    const sphere = part.geometry.boundingSphere;
    if (!sphere) return;
    centre.copy(sphere.center).applyMatrix4(node.matrixWorld);
    const coverage = (sphere.radius * node.matrixWorld.getMaxScaleOnAxis()) / Math.max(1e-6, camera.position.distanceTo(centre));
    const level = levels.find((candidate) => coverage < candidate.coverage);
    const next = level?.geometry ?? part.geometry;
    if (node.geometry !== next) node.geometry = next;
  });

  useEffect(() => invalidate(), [custom, imported, levels, invalidate]);
  return (
    <>
      {override?.material && <OverriddenMaterial spec={override.material} onReady={setCustom} />}
      <mesh
        ref={mesh}
        geometry={part.geometry}
        material={(override?.material && custom) || imported}
        matrix={part.matrix}
        matrixAutoUpdate={false}
        castShadow
        receiveShadow
      />
    </>
  );
}

const ModelPartNode = memo(function ModelPartNode({ objectId, part, override }: { objectId: string; part: LoadedPart; override?: PartOverride }) {
  const pivot = useMemo(() => {
    part.geometry.computeBoundingSphere();
    return part.geometry.boundingSphere!.center.clone().applyMatrix4(part.matrix).toArray() as Vec3;
  }, [part]);
  if (override?.hidden) return null;
  return (
    <PartFrame objectId={objectId} partKey={part.key} pivot={pivot} transform={override?.transform}>
      <ModelMesh part={part} override={override} />
    </PartFrame>
  );
});

function ModelObject({ object }: { object: SceneObject }) {
  const { resolveAsset, onModelParts, onModelError, onGeometry, attempt } = useSceneContext();
  const url = object.source.type === "model" ? resolveAsset(object.source.assetId) : null;
  const [loaded, setLoaded] = useState<{ url: string; model: LoadedModel } | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  const { id } = object;

  useEffect(() => {
    if (!url) return;
    let active = true;
    loadModel(url)
      .then((model) => {
        if (!active) return;
        setLoaded({ url, model });
        onModelParts?.(id, model.parts.map(({ key, name, material }) => ({ key, name, spec: specFromMaterial(material) })));
        invalidate();
      })
      .catch((error: unknown) => active && onModelError?.(id, error instanceof Error ? error : new Error("Unreadable file")));
    return () => {
      active = false;
    };
  }, [url, id, attempt, onModelParts, onModelError, invalidate]);

  useEffect(() => {
    if (loaded) onGeometry?.();
  }, [loaded, onGeometry]);

  if (!loaded || loaded.url !== url) return null;
  return loaded.model.parts.map((part) => <ModelPartNode key={part.key} objectId={id} part={part} override={object.parts[part.key]} />);
}

// ───────────── Scene tree ─────────────

function ObjectNode({ object, doc }: { object: SceneObject; doc: SceneDocument }) {
  const { registerObject } = useSceneContext();
  const invalidate = useThree((state) => state.invalidate);
  const { position, rotation, scale } = object.transform;
  const ref = useCallback((node: Group | null) => registerObject?.(object.id, node), [registerObject, object.id]);
  useEffect(() => invalidate(), [object, invalidate]);
  return (
    <group
      ref={ref}
      visible={object.visible}
      position={metres(position)}
      rotation={radians(rotation)}
      scale={scale}
      userData={{ objectId: object.id } satisfies PartUserData}
    >
      {object.source.type === "template" && <TemplateObject object={object} />}
      {object.source.type === "model" && <ModelObject object={object} />}
      {object.source.type === "group" && <ObjectChildren doc={doc} parentId={object.id} />}
    </group>
  );
}

export function ObjectChildren({ doc, parentId }: { doc: SceneDocument; parentId: string | null }) {
  return doc.objects
    .filter((object) => object.parentId === parentId)
    .map((object) => <ObjectNode key={object.id} object={object} doc={doc} />);
}
