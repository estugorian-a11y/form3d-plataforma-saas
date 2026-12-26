"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Box3, MathUtils, PerspectiveCamera, Vector3 } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { CameraState } from "../document/schema";
import type { Vec3 } from "../templates/types";

export interface CameraApi {
  /** Frames a box, optionally from a new direction given as [azimuth, elevation] in degrees. */
  fit: (box: Box3, options?: { view?: [number, number]; instant?: boolean; margin?: number }) => void;
  apply: (state: CameraState, instant?: boolean) => void;
  read: () => CameraState;
  zoom: (factor: number) => void;
}

export const DEFAULT_VIEW: [number, number] = [30, 14];
export const DEFAULT_FOV = 26;

interface Move {
  from: { position: Vector3; target: Vector3; fov: number };
  to: { position: Vector3; target: Vector3; fov: number };
  progress: number;
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const toMm = (v: Vector3): Vec3 => v.toArray().map((n) => Math.round(n * 100_000) / 100) as Vec3;
const direction = ([azimuth, elevation]: [number, number]) => {
  const [a, e] = [MathUtils.degToRad(azimuth), MathUtils.degToRad(elevation)];
  return new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
};

/** How far back a camera has to be to see a whole box. Uses its projected corners rather than a sphere, so wide products fill the frame. */
export function fitDistance(box: Box3, facing: Vector3, fov: number, aspect: number, margin: number): number {
  const target = box.getCenter(new Vector3());
  const right = new Vector3().crossVectors(new Vector3(0, 1, 0), facing).normalize();
  const up = new Vector3().crossVectors(facing, right);
  const tanV = Math.tan(MathUtils.degToRad(fov / 2));
  const tanH = tanV * aspect;
  let distance = 0.001;
  for (let i = 0; i < 8; i++) {
    const corner = new Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(target);
    const depth = corner.dot(facing);
    distance = Math.max(distance, depth + (Math.abs(corner.dot(right)) * margin) / tanH, depth + (Math.abs(corner.dot(up)) * margin) / tanV);
  }
  return distance;
}

export function CameraRig({
  ref,
  fov,
  enabled = true,
  enableZoom = true,
  enablePan = true,
  autoRotate = false,
  sway = false,
  minPolarAngle = 0,
  maxPolarAngle = Math.PI * 0.6,
  onStart,
  onSettled,
}: {
  ref?: Ref<CameraApi>;
  fov: number;
  enabled?: boolean;
  enableZoom?: boolean;
  enablePan?: boolean;
  autoRotate?: boolean;
  /** Drifts gently from side to side until someone takes over. */
  sway?: boolean;
  minPolarAngle?: number;
  maxPolarAngle?: number;
  onStart?: () => void;
  onSettled?: () => void;
}) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const controls = useRef<OrbitControlsImpl>(null);
  const move = useRef<Move | null>(null);

  const api = useMemo<CameraApi>(() => {
    const clip = () => {
      const distance = camera.position.distanceTo(controls.current?.target ?? new Vector3());
      camera.near = Math.max(0.0005, distance / 200);
      camera.far = distance * 60 + 10;
      camera.updateProjectionMatrix();
    };
    const go = (position: Vector3, target: Vector3, nextFov: number, instant: boolean) => {
      if (!controls.current) return;
      if (instant || reducedMotion()) {
        move.current = null;
        camera.position.copy(position);
        camera.fov = nextFov;
        controls.current.target.copy(target);
        controls.current.update();
        clip();
        invalidate();
        return;
      }
      move.current = {
        from: { position: camera.position.clone(), target: controls.current.target.clone(), fov: camera.fov },
        to: { position, target, fov: nextFov },
        progress: 0,
      };
      invalidate();
    };
    return {
      fit(box, { view, instant = false, margin = 1.18 } = {}) {
        if (box.isEmpty() || !controls.current) return;
        const target = box.getCenter(new Vector3());
        const facing = view ? direction(view) : camera.position.clone().sub(controls.current.target).normalize();
        const distance = fitDistance(box, facing, camera.fov, camera.aspect, margin);
        go(target.clone().addScaledVector(facing, distance), target, camera.fov, instant);
      },
      apply(state, instant = false) {
        go(new Vector3(...state.position).multiplyScalar(0.001), new Vector3(...state.target).multiplyScalar(0.001), state.fov, instant);
      },
      read: () => ({
        position: toMm(camera.position),
        target: toMm(controls.current?.target ?? new Vector3()),
        fov: Math.round(camera.fov * 100) / 100,
      }),
      zoom(factor) {
        if (!controls.current) return;
        const { target } = controls.current;
        go(target.clone().add(camera.position.clone().sub(target).multiplyScalar(factor)), target.clone(), camera.fov, false);
      },
    };
  }, [camera, invalidate]);
  useImperativeHandle(ref, () => api, [api]);

  useEffect(() => {
    if (move.current) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, fov, invalidate, size]);

  useFrame((_, delta) => {
    const current = move.current;
    if (!current || !controls.current) return;
    current.progress = Math.min(1, current.progress + Math.min(delta, 0.05) / 0.42);
    const t = 1 - (1 - current.progress) ** 3;
    camera.position.lerpVectors(current.from.position, current.to.position, t);
    controls.current.target.lerpVectors(current.from.target, current.to.target, t);
    camera.fov = MathUtils.lerp(current.from.fov, current.to.fov, t);
    controls.current.update();
    if (current.progress >= 1) {
      move.current = null;
      onSettled?.();
    }
    invalidate();
  });

  const drift = useRef({ base: null as number | null, time: 0, resumeAt: 0 });
  useFrame(({ clock }, delta) => {
    const orbit = controls.current;
    const state = drift.current;
    if (!sway || !orbit || move.current || reducedMotion()) return;
    if (clock.elapsedTime < state.resumeAt) {
      state.base = null;
      return;
    }
    state.base ??= orbit.getAzimuthalAngle() - Math.sin(state.time * 0.32) * 0.42;
    state.time += Math.min(delta, 0.05);
    orbit.setAzimuthalAngle(state.base + Math.sin(state.time * 0.32) * 0.42);
  });
  const clock = useThree((state) => state.clock);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={enabled}
      enableZoom={enableZoom}
      enablePan={enablePan}
      autoRotate={autoRotate}
      autoRotateSpeed={0.7}
      dampingFactor={0.09}
      minPolarAngle={minPolarAngle}
      maxPolarAngle={maxPolarAngle}
      onStart={() => {
        move.current = null;
        drift.current.resumeAt = Infinity;
        onStart?.();
      }}
      onChange={() => {
        const target = controls.current?.target;
        if (!target) return;
        const distance = camera.position.distanceTo(target);
        const near = Math.max(0.0005, distance / 200);
        if (Math.abs(near - camera.near) / camera.near > 0.05) {
          camera.near = near;
          camera.far = distance * 60 + 10;
          camera.updateProjectionMatrix();
        }
      }}
      onEnd={() => {
        drift.current.resumeAt = clock.elapsedTime + 5;
        onSettled?.();
      }}
    />
  );
}
