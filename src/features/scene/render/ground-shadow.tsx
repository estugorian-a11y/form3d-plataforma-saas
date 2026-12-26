"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, ShaderMaterial, Vector2, WebGLRenderTarget, type Object3D } from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

const RESOLUTION = 512;

/** Cheap fingerprint of what is on stage. Orbiting leaves it unchanged, so shadows are only redrawn when something moves. */
function fingerprint(root: Object3D): number {
  let hash = 17;
  root.traverseVisible((node) => {
    if (!(node instanceof Mesh) || node.userData.helper) return;
    const e = node.matrixWorld.elements;
    hash = (hash * 31 + (node.geometry as { id: number }).id) % 1e9;
    for (let i = 0; i < 16; i++) hash = (hash * 1.37 + e[i]! * (i + 1) * 7919) % 1e9;
  });
  return hash;
}

function createPass() {
  const target = () => new WebGLRenderTarget(RESOLUTION, RESOLUTION, { generateMipmaps: false });
  return {
    a: target(),
    b: target(),
    camera: new OrthographicCamera(),
    quad: new FullScreenQuad(),
    /** Opacity falls off with height above the floor. */
    height: new ShaderMaterial({
      uniforms: { reach: { value: 1 } },
      vertexShader: /* glsl */ `
        varying float vHeight;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vHeight = world.y;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        uniform float reach;
        varying float vHeight;
        void main() {
          float near = 1.0 - clamp(vHeight / reach, 0.0, 1.0);
          gl_FragColor = vec4(0.0, 0.0, 0.0, near * near);
        }`,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      side: 2,
    }),
    blur: new ShaderMaterial({
      uniforms: { map: { value: null }, step: { value: new Vector2() } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: /* glsl */ `
        uniform sampler2D map;
        uniform vec2 step;
        varying vec2 vUv;
        void main() {
          float sum = 0.0;
          float weight = 0.0;
          for (int i = -8; i <= 8; i++) {
            float w = exp(-float(i * i) / 32.0);
            sum += texture2D(map, vUv + step * float(i)).a * w;
            weight += w;
          }
          gl_FragColor = vec4(0.0, 0.0, 0.0, sum / weight);
        }`,
      depthTest: false,
      depthWrite: false,
      blending: 0,
    }),
  };
}

/** Soft darkening where the product meets the floor. Also refreshes the key light's shadow map when needed. */
export function GroundShadow({ root, radius, reach, opacity }: { root: RefObject<Object3D | null>; radius: number; reach: number; opacity: number }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const pass = useMemo(() => createPass(), []);
  const plane = useMemo(() => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), []);
  const material = useMemo(() => new MeshBasicMaterial({ map: pass.a.texture, transparent: true, depthWrite: false, toneMapped: false }), [pass]);
  const last = useRef(0);
  const side = radius * 4;

  useEffect(() => {
    last.current = 0;
  }, [radius, reach]);
  useEffect(() => {
    material.opacity = opacity;
  }, [material, opacity]);
  useEffect(
    () => () => {
      [pass.a, pass.b, pass.quad, pass.height, pass.blur, plane, material].forEach((resource) => resource.dispose());
    },
    [pass, plane, material],
  );

  useFrame(() => {
    if (!root.current) return;
    root.current.updateWorldMatrix(false, true);
    const current = fingerprint(root.current);
    if (current === last.current) return;
    last.current = current;
    gl.shadowMap.needsUpdate = true;

    const { a, b, camera, quad, height, blur } = pass;
    const half = side / 2;
    Object.assign(camera, { left: -half, right: half, top: half, bottom: -half, near: 0, far: reach * 1.5 });
    camera.position.set(0, reach * 1.2, 0);
    camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    height.uniforms.reach!.value = reach;

    const shadowNeeds = gl.shadowMap.needsUpdate;
    const { background, environment } = scene;
    const hidden: Object3D[] = [];
    scene.traverse((node) => {
      if ((node.userData.helper || node.userData.floor) && node.visible) hidden.push(node);
    });
    hidden.forEach((node) => (node.visible = false));
    scene.background = null;
    scene.environment = null;
    scene.overrideMaterial = height;
    gl.shadowMap.needsUpdate = false;
    gl.setRenderTarget(a);
    gl.setClearAlpha(0);
    gl.clear();
    gl.render(scene, camera);
    scene.overrideMaterial = null;
    scene.background = background;
    scene.environment = environment;
    hidden.forEach((node) => (node.visible = true));

    quad.material = blur;
    for (const spread of [1.6, 0.7]) {
      blur.uniforms.map!.value = a.texture;
      blur.uniforms.step!.value.set(spread / RESOLUTION, 0);
      gl.setRenderTarget(b);
      quad.render(gl);
      blur.uniforms.map!.value = b.texture;
      blur.uniforms.step!.value.set(0, spread / RESOLUTION);
      gl.setRenderTarget(a);
      quad.render(gl);
    }
    gl.setRenderTarget(null);
    gl.shadowMap.needsUpdate = shadowNeeds;
  });

  return <mesh geometry={plane} material={material} scale={[side, 1, side]} position-y={radius * 0.001} raycast={() => null} userData={{ floor: true }} renderOrder={-2} />;
}
