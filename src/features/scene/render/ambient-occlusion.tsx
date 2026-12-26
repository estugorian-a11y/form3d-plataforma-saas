"use client";

import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { DepthTexture, HalfFloatType, Matrix4, ShaderMaterial, UnsignedIntType, Vector2, WebGLRenderTarget } from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** Horizon-free occlusion estimate from depth alone: samples a spiral around each pixel in view space. */
const occlusionShader = /* glsl */ `
  uniform sampler2D tDepth;
  uniform mat4 projection;
  uniform mat4 projectionInverse;
  uniform float radius;
  varying vec2 vUv;

  vec3 viewPosition(vec2 uv) {
    vec4 clip = vec4(vec3(uv, texture2D(tDepth, uv).x) * 2.0 - 1.0, 1.0);
    vec4 view = projectionInverse * clip;
    return view.xyz / view.w;
  }

  void main() {
    if (texture2D(tDepth, vUv).x >= 0.99999) { gl_FragColor = vec4(1.0); return; }
    vec3 origin = viewPosition(vUv);
    vec3 normal = normalize(cross(dFdx(origin), dFdy(origin)));
    // A 4x4 pattern of angles, removed by the 4x4 blur in the next pass.
    vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
    float turn = (cell.x * 4.0 + cell.y) / 16.0 * 6.2831853;
    vec2 scale = vec2(projection[0][0], projection[1][1]) * 0.5 / -origin.z;
    float sum = 0.0;
    for (int i = 0; i < 16; i++) {
      float t = (float(i) + 0.5) / 16.0;
      float angle = float(i) * 2.3999632 + turn;
      vec2 offset = vec2(cos(angle), sin(angle)) * radius * sqrt(t) * scale;
      vec3 toSample = viewPosition(vUv + offset) - origin;
      float distance2 = dot(toSample, toSample);
      float falloff = max(0.0, 1.0 - distance2 / (radius * radius));
      sum += max(0.0, dot(normal, toSample) / sqrt(distance2 + 1e-10) - 0.06) * falloff;
    }
    gl_FragColor = vec4(vec3(clamp(1.0 - sum / 16.0 * 2.4, 0.0, 1.0)), 1.0);
  }
`;

const compositeShader = /* glsl */ `
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tOcclusion;
  uniform vec2 texel;
  varying vec2 vUv;

  void main() {
    vec4 color = texture2D(tColor, vUv);
    bool background = texture2D(tDepth, vUv).x >= 0.99999;
    if (!background) {
      float ao = 0.0;
      for (int x = 0; x < 4; x++)
        for (int y = 0; y < 4; y++)
          ao += texture2D(tOcclusion, vUv + (vec2(float(x), float(y)) - 1.5) * texel).r;
      color.rgb *= ao / 16.0;
      // The backdrop is an exact brand colour, so only the product is tone mapped.
      #ifdef TONE_MAPPING
        color.rgb = toneMapping(color.rgb);
      #endif
    }
    gl_FragColor = color;
    #include <colorspace_fragment>
  }
`;

/** Takes over rendering while mounted. Loaded on demand because most scenes do not need it. */
export default function AmbientOcclusion({ radius, samples }: { radius: number; samples: number }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const dpr = useThree((state) => state.viewport.dpr);
  const invalidate = useThree((state) => state.invalidate);

  const pipeline = useMemo(() => {
    const color = new WebGLRenderTarget(1, 1, { samples, type: HalfFloatType });
    color.depthTexture = new DepthTexture(1, 1, UnsignedIntType);
    const occlusion = new WebGLRenderTarget(1, 1, { depthBuffer: false });
    const estimate = new ShaderMaterial({
      vertexShader,
      fragmentShader: occlusionShader,
      uniforms: {
        tDepth: { value: color.depthTexture },
        projection: { value: new Matrix4() },
        projectionInverse: { value: new Matrix4() },
        radius: { value: radius * 0.22 },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const composite = new ShaderMaterial({
      vertexShader,
      fragmentShader: compositeShader,
      uniforms: {
        tColor: { value: color.texture },
        tDepth: { value: color.depthTexture },
        tOcclusion: { value: occlusion.texture },
        texel: { value: new Vector2(1, 1) },
      },
      depthTest: false,
      depthWrite: false,
    });
    return { color, occlusion, estimate, composite, quad: new FullScreenQuad() };
  }, [radius, samples]);

  useEffect(() => {
    const [width, height] = [Math.max(1, Math.round(size.width * dpr)), Math.max(1, Math.round(size.height * dpr))];
    pipeline.color.setSize(width, height);
    pipeline.occlusion.setSize(width, height);
    pipeline.composite.uniforms.texel!.value.set(1 / width, 1 / height);
    invalidate();
  }, [pipeline, size, dpr, invalidate]);

  useEffect(
    () => () => {
      pipeline.color.depthTexture?.dispose();
      pipeline.color.dispose();
      pipeline.occlusion.dispose();
      pipeline.estimate.dispose();
      pipeline.composite.dispose();
      pipeline.quad.dispose();
      invalidate();
    },
    [pipeline, invalidate],
  );

  useFrame(() => {
    const { color, occlusion, estimate, composite, quad } = pipeline;
    gl.setRenderTarget(color);
    gl.render(scene, camera);
    estimate.uniforms.projection!.value.copy(camera.projectionMatrix);
    estimate.uniforms.projectionInverse!.value.copy(camera.projectionMatrixInverse);
    quad.material = estimate;
    gl.setRenderTarget(occlusion);
    quad.render(gl);
    quad.material = composite;
    gl.setRenderTarget(null);
    quad.render(gl);
  }, 1);
  return null;
}
