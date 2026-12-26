import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CurvePath,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  LineCurve3,
  QuadraticBezierCurve3,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  CatmullRomCurve3,
} from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { GeometrySpec, Vec3 } from "../templates/types";

/** World units are metres, so physically based lights and shadows behave. */
export const MM = 0.001;

const weldMaps = new Map<string, Uint32Array>();

/** For every vertex, the first vertex sharing its position. Topology-only, so it is cached and reused while sizes change. */
function weldMap(geometry: BufferGeometry, cacheKey: string): Uint32Array {
  const cached = weldMaps.get(cacheKey);
  if (cached) return cached;
  const position = geometry.getAttribute("position");
  const first = new Map<string, number>();
  const map = new Uint32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const key = `${position.getX(i).toFixed(5)},${position.getY(i).toFixed(5)},${position.getZ(i).toFixed(5)}`;
    const existing = first.get(key);
    if (existing === undefined) first.set(key, i);
    map[i] = existing ?? i;
  }
  weldMaps.set(cacheKey, map);
  return map;
}

/** Computes normals as if coincident vertices were one, so a surface built from separate faces looks continuous. */
function smoothNormals(geometry: BufferGeometry, weld: Uint32Array): void {
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute("normal").array as Float32Array;
  for (let i = 0; i < weld.length; i++) {
    const target = weld[i]!;
    if (target === i) continue;
    for (let axis = 0; axis < 3; axis++) normals[target * 3 + axis]! += normals[i * 3 + axis]!;
  }
  for (let i = 0; i < weld.length; i++) {
    if (weld[i] !== i) continue;
    const length = Math.hypot(normals[i * 3]!, normals[i * 3 + 1]!, normals[i * 3 + 2]!) || 1;
    for (let axis = 0; axis < 3; axis++) normals[i * 3 + axis]! /= length;
  }
  for (let i = 0; i < weld.length; i++) {
    const target = weld[i]!;
    if (target !== i) for (let axis = 0; axis < 3; axis++) normals[i * 3 + axis] = normals[target * 3 + axis]!;
  }
}

/**
 * Projects texture coordinates in metres from the dominant axis of each triangle.
 * U follows the longest side of the object, which is how veneer and cloth are cut.
 */
function boxUv(source: BufferGeometry, size: Vec3): BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  const p = geometry.getAttribute("position").array as Float32Array;
  const uv = new Float32Array((p.length / 3) * 2);
  const axes = ([0, 1, 2] as const).map((axis) => {
    const [a, b] = [0, 1, 2].filter((n) => n !== axis) as [number, number];
    return size[a]! >= size[b]! ? [a, b] : [b, a];
  });
  for (let i = 0; i < p.length; i += 9) {
    const [ux, uy, uz] = [p[i + 3]! - p[i]!, p[i + 4]! - p[i + 1]!, p[i + 5]! - p[i + 2]!];
    const [vx, vy, vz] = [p[i + 6]! - p[i]!, p[i + 7]! - p[i + 1]!, p[i + 8]! - p[i + 2]!];
    const nx = Math.abs(uy * vz - uz * vy);
    const ny = Math.abs(uz * vx - ux * vz);
    const nz = Math.abs(ux * vy - uy * vx);
    const axis = nx > ny && nx > nz ? 0 : ny > nz ? 1 : 2;
    const [u, w] = axes[axis] as [number, number];
    for (let n = 0; n < 3; n++) {
      const out = (i / 3 + n) * 2;
      uv[out] = p[i + n * 3 + u]! + axis * 0.37;
      uv[out + 1] = p[i + n * 3 + w]! + axis * 0.21;
    }
  }
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
  return geometry;
}

function scaleUv(geometry: BufferGeometry, u: number, v: number, swap = false): BufferGeometry {
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) {
    const x = uv.getX(i) * u;
    const y = uv.getY(i) * v;
    uv.setXY(i, swap ? y : x, swap ? x : y);
  }
  return geometry;
}

const CORNER_SEGMENTS = 7;

/** Rounded box whose faces can swell (crown) and which can be bent around the vertical axis. */
function softBox(size: Vec3, radius: number, crown: number, bend: number, faceSegments: number): BufferGeometry {
  const half = size.map((s) => s / 2) as Vec3;
  const r = Math.max(0, Math.min(radius, ...half.map((h) => h * 0.999)));
  const longest = Math.max(...size);
  // Flat faces need few vertices; rounded edges always get the same number.
  const flats = size.map((s) => Math.max(1, Math.round(faceSegments * (s / longest))));
  const divisions = flats.map((flat) => flat + CORNER_SEGMENTS * 2) as Vec3;
  const geometry = new BoxGeometry(2, 2, 2, ...divisions);
  const weld = weldMap(geometry, divisions.join("x"));
  const position = geometry.getAttribute("position");
  const thin = size.indexOf(Math.min(...size));
  const p = new Vector3();
  const inner = new Vector3();
  const direction = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const unit = [p.x, p.y, p.z];
    for (let axis = 0; axis < 3; axis++) {
      const flat = 1 - r / half[axis]!;
      const step = Math.round(((unit[axis]! + 1) / 2) * divisions[axis]!);
      const fromEdge = Math.min(step, divisions[axis]! - step);
      const mapped =
        fromEdge >= CORNER_SEGMENTS
          ? flat * ((2 * (step - CORNER_SEGMENTS)) / flats[axis]! - 1)
          : Math.sign(step - divisions[axis]! / 2) * (flat + (1 - flat) * Math.tan((1 - fromEdge / CORNER_SEGMENTS) * (Math.PI / 4)));
      p.setComponent(axis, mapped * half[axis]!);
      const limit = half[axis]! - r;
      inner.setComponent(axis, Math.min(limit, Math.max(-limit, p.getComponent(axis))));
    }
    direction.subVectors(p, inner);
    if (r > 0 && direction.lengthSq() > 0) p.copy(inner).addScaledVector(direction.normalize(), r);
    if (crown) {
      const profile = [0, 1, 2].map((axis) => Math.cos((Math.min(1, Math.abs(p.getComponent(axis)) / half[axis]!) * Math.PI) / 2));
      for (let axis = 0; axis < 3; axis++) {
        const [u, w] = [0, 1, 2].filter((n) => n !== axis);
        const swell = Math.sqrt(profile[u!]! * profile[w!]!) * crown * (axis === thin ? 1 : 0.3);
        p.setComponent(axis, p.getComponent(axis) + (p.getComponent(axis) / half[axis]!) * swell);
      }
    }
    if (bend) p.z += bend * (1 - (p.x / half[0]) ** 2);
    position.setXYZ(i, p.x * MM, p.y * MM, p.z * MM);
  }
  smoothNormals(geometry, weld);
  return boxUv(geometry, size);
}

/** Polyline with rounded corners. */
function roundedPath(points: Vec3[], corner: number, closed: boolean): CurvePath<Vector3> {
  const path = new CurvePath<Vector3>();
  const vs = points.map((point) => new Vector3(...point).multiplyScalar(MM));
  const radius = corner * MM;
  const count = vs.length;
  const at = (i: number) => vs[(i + count) % count]!;
  const cut = (i: number, towards: number) => {
    const [from, to] = [at(i), at(towards)];
    const distance = from.distanceTo(to);
    return from.clone().lerp(to, Math.min(radius, distance * 0.499) / distance);
  };
  const segments = closed ? count : count - 1;
  for (let i = 0; i < segments; i++) {
    const start = closed || i > 0 ? cut(i, i + 1) : at(i).clone();
    const lastSegment = !closed && i === segments - 1;
    const end = lastSegment ? at(i + 1).clone() : cut(i + 1, i);
    path.add(new LineCurve3(start, end));
    if (!lastSegment && radius > 0) path.add(new QuadraticBezierCurve3(end.clone(), at(i + 1).clone(), cut(i + 1, i + 2)));
  }
  return path;
}

function strap({ path, widths, thickness }: Extract<GeometrySpec, { type: "strap" }>): BufferGeometry {
  const curve = new CatmullRomCurve3(path.map(([z, y]) => new Vector3(0, y * MM, z * MM)), false, "centripetal");
  const steps = 72;
  const profile = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const arcLength = curve.getLength();
  const tangent = new Vector3();
  const side = new Vector3(1, 0, 0);
  const normal = new Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const centre = curve.getPointAt(t);
    curve.getTangentAt(t, tangent);
    normal.crossVectors(side, tangent).normalize();
    // Round off the free end.
    const end = Math.min(1, (1 - t) * arcLength * 1000 / 5);
    const halfW = ((widths[0] + (widths[1] - widths[0]) * t) / 2) * MM * Math.sqrt(1 - (1 - end) ** 2 * 0.75);
    const halfT = (thickness / 2) * MM;
    for (let j = 0; j <= profile; j++) {
      const angle = (j / profile) * Math.PI * 2;
      const squash = (value: number, power: number) => Math.sign(value) * Math.abs(value) ** power;
      const x = squash(Math.cos(angle), 0.35) * halfW;
      const n = squash(Math.sin(angle), 0.6) * halfT;
      positions.push(centre.x + x, centre.y + normal.y * n, centre.z + normal.z * n);
      uvs.push(t * arcLength, x);
    }
  }
  const row = profile + 1;
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < profile; j++) {
      const a = i * row + j;
      index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  for (const [start, flip] of [[0, false], [steps * row, true]] as const) {
    for (let j = 1; j < profile - 1; j++) index.push(...(flip ? [start, start + j, start + j + 1] : [start, start + j + 1, start + j]));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(index);
  smoothNormals(geometry, weldMap(geometry, `strap:${JSON.stringify([path, widths, thickness])}`));
  return geometry;
}

function lathe(profile: [number, number][]): BufferGeometry {
  const maxRadius = Math.max(...profile.map(([r]) => r)) * MM;
  const points = profile.map(([r, y]) => new Vector2(Math.max(0, r) * MM, y * MM));
  const total = points.slice(1).reduce((sum, point, i) => sum + point.distanceTo(points[i]!), 0);
  const geometry = scaleUv(new LatheGeometry(points, 96), maxRadius * Math.PI * 2, total);
  return toCreasedNormals(geometry, 0.62);
}

function cylinder({ top, bottom, height, segments = 40, bevel = 0 }: Extract<GeometrySpec, { type: "cylinder" }>): BufferGeometry {
  const circumference = Math.PI * 2 * Math.max(top, bottom) * MM;
  if (!bevel) {
    const geometry = new CylinderGeometry(top * MM, bottom * MM, height * MM, segments);
    return scaleUv(geometry, circumference, height * MM, true);
  }
  const b = Math.min(bevel, height / 3, top || Infinity, bottom || Infinity);
  const h = height / 2;
  const points = [
    [0, -h], [bottom - b, -h], [bottom - b * 0.3, -h + b * 0.3], [bottom, -h + b],
    [top, h - b], [top - b * 0.3, h - b * 0.3], [top - b, h], [0, h],
  ].map(([r, y]) => new Vector2(Math.max(0, r!) * MM, y! * MM));
  const geometry = scaleUv(new LatheGeometry(points, segments), circumference, height * MM, true);
  return toCreasedNormals(geometry, segments <= 8 ? 0.4 : 0.9);
}

function slab({ shape, size, corner, bevel }: Extract<GeometrySpec, { type: "slab" }>): BufferGeometry {
  const [w, t, d] = size;
  const outline = new Shape();
  const [x, z] = [(w / 2 - bevel) * MM, (d / 2 - bevel) * MM];
  if (shape === "ellipse") {
    outline.absellipse(0, 0, x, z, 0, Math.PI * 2, false, 0);
  } else {
    const r = Math.max(0.0001, Math.min(corner * MM, x, z));
    outline.moveTo(-x + r, -z);
    outline.lineTo(x - r, -z);
    outline.quadraticCurveTo(x, -z, x, -z + r);
    outline.lineTo(x, z - r);
    outline.quadraticCurveTo(x, z, x - r, z);
    outline.lineTo(-x + r, z);
    outline.quadraticCurveTo(-x, z, -x, z - r);
    outline.lineTo(-x, -z + r);
    outline.quadraticCurveTo(-x, -z, -x + r, -z);
  }
  const geometry = new ExtrudeGeometry(outline, {
    depth: Math.max(0.0001, (t - bevel * 2) * MM),
    bevelEnabled: bevel > 0,
    bevelSize: bevel * MM,
    bevelThickness: bevel * MM,
    bevelSegments: 3,
    curveSegments: shape === "ellipse" ? 96 : 20,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bevel * MM, 0);
  return boxUv(toCreasedNormals(geometry, 0.6), size);
}

function extrude({ points, depth, bevel }: Extract<GeometrySpec, { type: "extrude" }>): BufferGeometry {
  const outline = new Shape(points.map(([x, y]) => new Vector2(x * MM, y * MM)));
  const geometry = new ExtrudeGeometry(outline, {
    depth: depth * MM,
    bevelEnabled: bevel > 0,
    bevelSize: bevel * MM,
    bevelThickness: bevel * MM,
    bevelSegments: 3,
  });
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return boxUv(toCreasedNormals(geometry, 0.7), [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), depth]);
}

export function buildGeometry(spec: GeometrySpec): BufferGeometry {
  switch (spec.type) {
    case "box": {
      const radius = spec.radius ?? 0;
      return radius > 0
        ? softBox(spec.size, radius, 0, 0, 1)
        : boxUv(new BoxGeometry(...(spec.size.map((s) => s * MM) as Vec3)), spec.size);
    }
    case "cushion":
      return softBox(spec.size, spec.radius, spec.crown ?? 0, spec.bend ?? 0, spec.crown || spec.bend ? 18 : 1);
    case "cylinder":
      return cylinder(spec);
    case "sphere": {
      const r = spec.radius * MM;
      return scaleUv(new SphereGeometry(r, 64, 40), Math.PI * 2 * r, Math.PI * r);
    }
    case "torus": {
      const geometry = new TorusGeometry(spec.radius * MM, spec.tube * MM, 20, 96);
      return scaleUv(geometry, Math.PI * 2 * spec.radius * MM, Math.PI * 2 * spec.tube * MM);
    }
    case "tube": {
      const path = roundedPath(spec.points, spec.corner ?? 0, spec.closed ?? false);
      const total = path.getLength();
      const segments = Math.min(320, Math.max(8, Math.round(total / Math.max(0.0015, spec.radius * MM * 1.4))));
      const geometry = new TubeGeometry(path, segments, spec.radius * MM, 16, spec.closed);
      return scaleUv(geometry, total, Math.PI * 2 * spec.radius * MM);
    }
    case "lathe":
      return lathe(spec.profile);
    case "slab":
      return slab(spec);
    case "extrude":
      return extrude(spec);
    case "strap":
      return strap(spec);
  }
}
