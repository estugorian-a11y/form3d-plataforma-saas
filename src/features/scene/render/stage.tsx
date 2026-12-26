"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { Color, MathUtils, type DirectionalLight, type Object3D } from "three";
import type { Lighting } from "../document/schema";
import { GroundShadow } from "./ground-shadow";

export interface StageBounds {
  /** Half of the longest side of everything in the scene, in metres. */
  radius: number;
  height: number;
}

const SHADOW_MAP = { low: 1024, medium: 2048, high: 4096 } as const;

/** Photographic light rigs built from emissive cards, rendered once into an environment map. */
function Cards({ kind }: { kind: Lighting["environment"] }) {
  switch (kind) {
    case "studio":
      return (
        <>
          <color attach="background" args={["#8d9294"]} />
          <Lightformer form="rect" intensity={3.2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[9, 9, 1]} />
          <Lightformer form="rect" intensity={2.6} position={[-6, 2.5, 2]} rotation-y={Math.PI / 2} scale={[7, 4, 1]} />
          <Lightformer form="rect" intensity={1.5} position={[6, 2, 3]} rotation-y={-Math.PI / 2} scale={[4, 5, 1]} />
          <Lightformer form="rect" intensity={1} position={[0, 1.5, 7]} rotation-y={Math.PI} scale={[8, 1.4, 1]} />
          <Lightformer form="rect" color="#55595b" intensity={0.6} position={[0, -3, 0]} rotation-x={-Math.PI / 2} scale={[14, 14, 1]} />
        </>
      );
    case "soft":
      return (
        <>
          <color attach="background" args={["#c9cccd"]} />
          <Lightformer form="circle" intensity={2} position={[0, 7, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} />
          <Lightformer form="rect" intensity={1.1} position={[0, 2, 7]} rotation-y={Math.PI} scale={[12, 6, 1]} />
        </>
      );
    case "contrast":
      return (
        <>
          <color attach="background" args={["#17191a"]} />
          <Lightformer form="rect" intensity={7} position={[-5, 3, 1]} rotation-y={Math.PI / 2} scale={[5, 2.2, 1]} />
          <Lightformer form="rect" intensity={5} position={[5, 3.5, -2]} rotation-y={-Math.PI / 2} scale={[4, 1, 1]} />
          <Lightformer form="rect" intensity={3} position={[0, 6, -1]} rotation-x={Math.PI / 2} scale={[6, 1.6, 1]} />
        </>
      );
    case "daylight":
      return (
        <>
          <color attach="background" args={["#a9b9c4"]} />
          <Lightformer form="rect" color="#dbe9f4" intensity={2.4} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[14, 14, 1]} />
          <Lightformer form="circle" color="#fff0d6" intensity={14} position={[5, 5, 4]} rotation={[0, -2.3, 0]} scale={1.8} />
          <Lightformer form="rect" color="#b9ab97" intensity={0.7} position={[0, -3, 0]} rotation-x={-Math.PI / 2} scale={[14, 14, 1]} />
        </>
      );
  }
}

function KeyLight({ lighting, bounds }: { lighting: Lighting; bounds: StageBounds }) {
  const light = useRef<DirectionalLight>(null);
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const r = bounds.radius;
  const angle = MathUtils.degToRad(lighting.keyAngle);
  const mapSize = SHADOW_MAP[lighting.shadowQuality];

  useLayoutEffect(() => {
    const shadow = light.current?.shadow;
    if (!shadow) return;
    const extent = r * 2.6;
    Object.assign(shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: r * 0.1, far: r * 14 });
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = r * 0.012;
    shadow.bias = -0.0002;
    shadow.radius = lighting.shadowQuality === "low" ? 3 : 6;
    shadow.map?.dispose();
    shadow.map = null;
  }, [r, mapSize, lighting.shadowQuality]);

  useLayoutEffect(() => {
    // GroundShadow requests an update when geometry moves; the light only does so when it changes itself.
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    invalidate();
  }, [gl, r, mapSize, angle, lighting.shadows, lighting.shadowQuality, invalidate]);

  return (
    <directionalLight
      ref={light}
      position={[Math.sin(angle) * r * 4, r * 5.5, Math.cos(angle) * r * 4]}
      intensity={lighting.keyIntensity}
      castShadow={lighting.shadows}
      shadow-mapSize-width={mapSize}
      shadow-mapSize-height={mapSize}
    />
  );
}

export function Stage({ lighting, bounds, root }: { lighting: Lighting; bounds: StageBounds; root: RefObject<Object3D | null> }) {
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  const background = useMemo(() => new Color(lighting.background), [lighting.background]);
  const r = bounds.radius;

  useEffect(() => {
    scene.background = background;
    scene.environmentIntensity = lighting.environmentIntensity * 0.42;
    invalidate();
  }, [scene, background, lighting.environmentIntensity, invalidate]);

  return (
    <>
      <Environment key={lighting.environment} frames={1} resolution={256}>
        <Cards kind={lighting.environment} />
      </Environment>
      <KeyLight lighting={lighting} bounds={bounds} />
      <directionalLight position={[-r * 4, r * 2, r * 2]} intensity={lighting.fillIntensity} />
      {lighting.shadows && (
        <>
          <mesh rotation-x={-Math.PI / 2} receiveShadow raycast={() => null} renderOrder={-1} userData={{ floor: true }}>
            <planeGeometry args={[r * 30, r * 30]} />
            <shadowMaterial transparent opacity={0.1} depthWrite={false} />
          </mesh>
          <GroundShadow root={root} radius={r} reach={Math.max(bounds.height * 0.4, r * 0.3)} opacity={0.5} />
        </>
      )}
    </>
  );
}
