"use client";

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import {
  Color,
  LinearSRGBColorSpace,
  MeshPhysicalMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  type Texture,
} from "three";
import type { MaterialSpec } from "../materials/spec";
import { getPattern } from "./patterns";
import { useSceneContext } from "./context";
import { limitTexture } from "./limits";

const loader = new TextureLoader();
const images = new Map<string, Promise<Texture>>();

function loadImage(url: string): Promise<Texture> {
  let pending = images.get(url);
  if (!pending) {
    pending = loader.loadAsync(url);
    pending.catch(() => images.delete(url));
    images.set(url, pending);
  }
  return pending;
}

/** Loads an uploaded texture. Returns null while loading or if it cannot be read, so the surface falls back to its pattern. */
function useImage(assetId: string | null, srgb: boolean): Texture | null {
  const { resolveAsset, maxTextureSize } = useSceneContext();
  const invalidate = useThree((state) => state.invalidate);
  const url = assetId ? resolveAsset(assetId) : null;
  const [loaded, setLoaded] = useState<{ key: string; texture: Texture } | null>(null);
  const key = `${url}@${maxTextureSize}`;

  useEffect(() => {
    if (!url) return;
    let active = true;
    let texture: Texture | null = null;
    loadImage(url)
      .then((source) => {
        if (!active) return;
        texture = limitTexture(source.clone(), maxTextureSize);
        texture.colorSpace = srgb ? SRGBColorSpace : LinearSRGBColorSpace;
        texture.wrapS = texture.wrapT = RepeatWrapping;
        texture.anisotropy = 8;
        texture.needsUpdate = true;
        setLoaded({ key, texture });
        invalidate();
      })
      .catch(() => undefined);
    return () => {
      active = false;
      texture?.dispose();
    };
  }, [url, key, srgb, maxTextureSize, invalidate]);

  return url && loaded?.key === key ? loaded.texture : null;
}

/** Uploaded images have no physical size, so one repeat covers this many metres at texture scale 1. */
const IMAGE_TILE = 0.5;

/**
 * Creates one material per surface and updates it in place, so dragging a slider never recompiles a shader.
 * `uvInMetres` is true for generated geometry; imported meshes bring their own 0..1 layout.
 */
export function useSpecMaterial(spec: MaterialSpec, uvInMetres: boolean): MeshPhysicalMaterial {
  const image = useImage(spec.mapAssetId, true);
  const imageNormal = useImage(spec.normalMapAssetId, false);
  const { wireframe } = useSceneContext();
  const invalidate = useThree((state) => state.invalidate);
  const pattern = getPattern(spec.pattern);

  // Clones share the image on the GPU but keep their own repeat.
  const tint = useMemo(() => image ?? pattern?.tint?.clone() ?? null, [image, pattern]);
  const normal = useMemo(() => imageNormal ?? pattern?.normal.clone() ?? null, [imageNormal, pattern]);
  const material = useMemo(() => new MeshPhysicalMaterial(), []);
  useEffect(() => () => material.dispose(), [material]);

  useLayoutEffect(() => {
    const glass = spec.category === "glass";
    material.color.set(spec.color);
    material.roughness = spec.roughness;
    material.metalness = spec.metalness;
    material.clearcoat = spec.clearcoat;
    material.clearcoatRoughness = 0.12;
    material.sheen = spec.sheen;
    material.sheenRoughness = 0.55;
    material.sheenColor = new Color(spec.color).lerp(new Color("#ffffff"), 0.35);
    material.opacity = glass ? 1 : spec.opacity;
    material.transparent = !glass && spec.opacity < 1;
    // Squared, because even a little diffuse white makes clear glass look like milk.
    material.transmission = glass ? 1 - spec.opacity ** 2 : 0;
    material.ior = 1.5;
    // Large softboxes would otherwise turn clear panes milky.
    material.specularIntensity = glass ? 0.45 : 1;
    material.thickness = glass ? 0.004 : 0;
    material.attenuationColor = new Color(spec.color);
    material.attenuationDistance = glass ? 0.05 : Infinity;
    material.wireframe = wireframe;
    if (Boolean(material.map) !== Boolean(tint) || Boolean(material.normalMap) !== Boolean(normal)) material.needsUpdate = true;
    material.map = tint;
    material.normalMap = normal;
    material.normalScale = new Vector2(spec.normalStrength, spec.normalStrength);
    const repeat = (texture: Texture | null, tile: number) => {
      if (!texture) return;
      const value = uvInMetres ? 1 / (tile * spec.textureScale) : 1 / spec.textureScale;
      texture.repeat.set(value, value);
    };
    repeat(tint, image ? IMAGE_TILE : (pattern?.tile ?? 1));
    repeat(normal, imageNormal ? IMAGE_TILE : (pattern?.tile ?? 1));
    invalidate();
  }, [spec, tint, normal, wireframe, material, uvInMetres, image, imageNormal, pattern, invalidate]);

  return material;
}
