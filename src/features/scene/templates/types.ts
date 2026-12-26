import type { MaterialCategory, MaterialSpec } from "../materials/spec";

export type Vec3 = [number, number, number];
export type ParamValue = number | string | boolean;
export type ParamValues = Record<string, ParamValue>;
export type SlotValues = Record<string, MaterialSpec>;

/** A condition on other choices. Every clause must hold. */
export interface Condition {
  param?: { key: string; in: ParamValue[] };
  slot?: { key: string; category: MaterialCategory[] };
  not?: Condition;
}

interface ParamBase {
  key: string;
  label: string;
  when?: Condition;
}

export type ParamDef =
  | (ParamBase & { type: "length"; min: number; max: number; default: number; axis?: 0 | 1 | 2 })
  | (ParamBase & { type: "count"; min: number; max: number; default: number })
  | (ParamBase & { type: "choice"; options: { value: string; label: string; when?: Condition }[]; default: string })
  | (ParamBase & { type: "toggle"; default: boolean });

export interface SlotDef {
  key: string;
  label: string;
  categories: { category: MaterialCategory; when?: Condition }[];
  default: MaterialSpec;
  when?: Condition;
}

/** Serializable geometry description, in millimetres. Turned into buffers by render/geometry.ts. */
export type GeometrySpec =
  | { type: "box"; size: Vec3; radius?: number }
  | { type: "cushion"; size: Vec3; radius: number; crown?: number; bend?: number }
  | { type: "cylinder"; top: number; bottom: number; height: number; segments?: number; bevel?: number }
  | { type: "sphere"; radius: number }
  | { type: "torus"; radius: number; tube: number }
  | { type: "tube"; points: Vec3[]; radius: number; closed?: boolean; corner?: number }
  | { type: "lathe"; profile: [number, number][] }
  | { type: "slab"; shape: "rect" | "ellipse"; size: Vec3; corner: number; bevel: number }
  | { type: "extrude"; points: [number, number][]; depth: number; bevel: number; smooth?: boolean }
  | { type: "strap"; path: [number, number][]; widths: [number, number]; thickness: number };

export interface MeshSpec {
  geometry: GeometrySpec;
  position?: Vec3;
  /** Euler angles in degrees. */
  rotation?: Vec3;
  slot: string;
}

/** A selectable component of a product. */
export interface PartSpec {
  key: string;
  name: string;
  meshes: MeshSpec[];
}

export interface TemplateDef {
  id: string;
  name: string;
  /** Singular noun used in generated copy. */
  noun: string;
  kind: "product" | "primitive";
  industry: string;
  description: string;
  params: ParamDef[];
  slots: SlotDef[];
  /** Must be pure. Origin is the centre of the footprint, resting on y = 0. */
  build(params: ParamValues): PartSpec[];
}

export const num = (params: ParamValues, key: string) => params[key] as number;
export const str = (params: ParamValues, key: string) => params[key] as string;
export const bool = (params: ParamValues, key: string) => params[key] as boolean;

export const length = (
  key: string,
  label: string,
  min: number,
  max: number,
  value: number,
  axis?: 0 | 1 | 2,
  when?: Condition,
): ParamDef => ({ type: "length", key, label, min, max, default: value, axis, when });

export const footprint = (w: [number, number, number], h: [number, number, number], d: [number, number, number]): ParamDef[] => [
  length("width", "Width", ...w, 0),
  length("height", "Height", ...h, 1),
  length("depth", "Depth", ...d, 2),
];

/** Mirrors a mesh to the four corners of a rectangle. */
export const corners = (x: number, z: number): [number, number][] => [
  [-x, -z],
  [x, -z],
  [-x, z],
  [x, z],
];

export const spread = (count: number, span: number): number[] =>
  Array.from({ length: count }, (_, i) => -span / 2 + (span / count) * (i + 0.5));
