import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace, type Texture } from "three";
import type { SurfacePattern } from "../materials/spec";

/**
 * Tileable surface textures computed on first use, so no image files ship with the app.
 * Each pattern is a height field, turned into a normal map, plus an optional tint that multiplies the base colour.
 */

const SIZE = 512;

interface Pattern {
  /** Edge length of one tile, in metres. */
  tile: number;
  /** Relief used for the normal map. */
  depth: number;
  height: (u: number, v: number) => number;
  tint?: (u: number, v: number, height: number) => number;
}

/** Deterministic lattice noise that wraps after `period` cells. */
function noise(x: number, y: number, periodX: number, periodY: number, seed: number): number {
  const hash = (ix: number, iy: number) => {
    const a = ((ix % periodX) + periodX) % periodX;
    const b = ((iy % periodY) + periodY) % periodY;
    let h = Math.imul(a + seed * 131, 374761393) + Math.imul(b + seed * 17, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const [fx, fy] = [smooth(x - ix), smooth(y - iy)];
  const top = hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx;
  const bottom = hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx;
  return top * (1 - fy) + bottom * fy;
}

const fbm = (u: number, v: number, cellsU: number, cellsV: number, octaves: number, seed: number) => {
  let sum = 0;
  let amplitude = 0.5;
  for (let i = 0; i < octaves; i++) {
    const f = 2 ** i;
    sum += amplitude * noise(u * cellsU * f, v * cellsV * f, cellsU * f, cellsV * f, seed + i);
    amplitude /= 2;
  }
  return sum / (1 - 0.5 ** octaves);
};

/** Distance to the nearest of a jittered grid of points: pebbles, pores, curls. */
function cells(u: number, v: number, count: number, seed: number): [number, number] {
  const [x, y] = [u * count, v * count];
  let [first, second] = [9, 9];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const [cx, cy] = [Math.floor(x) + dx, Math.floor(y) + dy];
      const px = cx + 0.15 + 0.7 * noise(cx, cy, count, count, seed);
      const py = cy + 0.15 + 0.7 * noise(cx, cy, count, count, seed + 7);
      const distance = Math.hypot(px - x, py - y);
      if (distance < first) [first, second] = [distance, first];
      else if (distance < second) second = distance;
    }
  }
  return [first, second];
}

const grain = (u: number, v: number) => {
  // Rings are stretched along U and warped slowly, which reads as flat-sawn timber.
  const warp = fbm(u, v, 1, 4, 3, 3);
  const spacing = fbm(u, v, 1, 6, 2, 41);
  const rings = 0.5 + 0.5 * Math.sin((v * 17 + warp * 2.4 + spacing * 3) * Math.PI * 2);
  const fibre = fbm(u, v, 7, 256, 2, 11);
  return { rings: rings ** 2.4, fibre };
};

const PATTERNS: Record<Exclude<SurfacePattern, "none">, Pattern> = {
  wood: {
    tile: 0.62,
    depth: 0.7,
    height: (u, v) => {
      const { rings, fibre } = grain(u, v);
      return 0.7 - fibre * 0.42 - rings * 0.06;
    },
    tint: (u, v) => {
      const { rings, fibre } = grain(u, v);
      return 1 - rings * 0.085 - Math.max(0, fibre - 0.48) * 0.42 - fbm(u, v, 1, 5, 2, 29) * 0.13;
    },
  },
  weave: {
    tile: 0.055,
    depth: 2.4,
    height: (u, v) => {
      const n = 22;
      const [x, y] = [u * n, v * n];
      const over = (Math.floor(x) + Math.floor(y)) % 2 === 0;
      const [fx, fy] = [(x % 1) - 0.5, (y % 1) - 0.5];
      const thread = over ? Math.cos(fy * Math.PI) * (0.55 + 0.45 * Math.cos(fx * Math.PI)) : Math.cos(fx * Math.PI) * (0.55 + 0.45 * Math.cos(fy * Math.PI));
      return thread * 0.85 + noise(u * 160, v * 160, 160, 160, 5) * 0.2;
    },
    tint: (u, v, h) => 0.8 + h * 0.14 + noise(u * 22, v * 22, 22, 22, 9) * 0.1,
  },
  boucle: {
    tile: 0.12,
    depth: 3.6,
    height: (u, v) => {
      const [d] = cells(u, v, 22, 3);
      const [e] = cells(u, v, 41, 13);
      return Math.max(0, 1 - d * 1.25) * 0.8 + Math.max(0, 1 - e * 1.3) * 0.35;
    },
    tint: (_u, _v, h) => 0.74 + Math.min(1, h) * 0.26,
  },
  leather: {
    tile: 0.11,
    depth: 1.5,
    height: (u, v) => {
      const [d1, d2] = cells(u, v, 44, 21);
      const [e1, e2] = cells(u, v, 19, 5);
      const crease = Math.min(1, (d2 - d1) * 3.2);
      const wrinkle = Math.min(1, (e2 - e1) * 5);
      return crease * 0.55 + wrinkle * 0.2 + fbm(u, v, 6, 6, 3, 2) * 0.35;
    },
    tint: (u, v, h) => 0.87 + h * 0.07 + fbm(u, v, 3, 3, 3, 8) * 0.09,
  },
  brushed: {
    tile: 0.25,
    depth: 0.42,
    height: (u, v) => fbm(u, v, 3, 300, 2, 4),
  },
  stone: {
    tile: 0.9,
    depth: 0.12,
    height: (u, v) => fbm(u, v, 40, 40, 2, 6),
    tint: (u, v) => {
      const warp = fbm(u, v, 4, 4, 5, 15);
      const vein = Math.abs(Math.sin((u + v * 2 + warp * 1.7) * Math.PI * 2));
      const fine = Math.abs(Math.sin((u * 3 - v + fbm(u, v, 5, 5, 4, 31) * 2.4) * Math.PI * 2));
      return 1 - Math.max(0, 1 - vein * 7) * 0.3 - Math.max(0, 1 - fine * 14) * 0.13 - warp * 0.12;
    },
  },
};

export interface PatternTextures {
  tile: number;
  normal: Texture;
  tint: Texture | null;
}

function toTexture(data: Uint8Array, srgb: boolean): Texture {
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  if (srgb) texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function compute(pattern: Pattern): PatternTextures {
  const heights = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) heights[y * SIZE + x] = pattern.height(x / SIZE, y / SIZE);
  const at = (x: number, y: number) => heights[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]!;
  const normal = new Uint8Array(SIZE * SIZE * 4);
  const tint = pattern.tint ? new Uint8Array(SIZE * SIZE * 4) : null;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      const dx = (at(x - 1, y) - at(x + 1, y)) * pattern.depth;
      const dy = (at(x, y - 1) - at(x, y + 1)) * pattern.depth;
      const inv = 1 / Math.hypot(dx, dy, 1);
      normal[i] = (dx * inv * 0.5 + 0.5) * 255;
      normal[i + 1] = (dy * inv * 0.5 + 0.5) * 255;
      normal[i + 2] = (inv * 0.5 + 0.5) * 255;
      normal[i + 3] = 255;
      if (tint) {
        const value = Math.max(0, Math.min(1, pattern.tint!(x / SIZE, y / SIZE, at(x, y)))) * 255;
        tint[i] = tint[i + 1] = tint[i + 2] = value;
        tint[i + 3] = 255;
      }
    }
  }
  return { tile: pattern.tile, normal: toTexture(normal, false), tint: tint && toTexture(tint, true) };
}

const cache = new Map<SurfacePattern, PatternTextures>();

export function getPattern(pattern: SurfacePattern): PatternTextures | null {
  if (pattern === "none") return null;
  let textures = cache.get(pattern);
  if (!textures) cache.set(pattern, (textures = compute(PATTERNS[pattern])));
  return textures;
}
