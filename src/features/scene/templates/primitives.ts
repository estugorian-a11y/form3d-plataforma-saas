import { material } from "../materials/library";
import { MATERIAL_CATEGORIES } from "../materials/spec";
import { footprint, length, num, type GeometrySpec, type ParamDef, type ParamValues, type TemplateDef } from "./types";

const surface: TemplateDef["slots"] = [
  { key: "surface", label: "Surface", categories: MATERIAL_CATEGORIES.map((category) => ({ category })), default: material("plastic", "matte", "White") },
];

function primitive(id: string, name: string, params: ParamDef[], geometry: (p: ParamValues) => { spec: GeometrySpec; y: number }): TemplateDef {
  return {
    id: `primitive-${id}`,
    name,
    noun: name.toLowerCase(),
    kind: "primitive",
    industry: "Primitives",
    description: `Basic ${name.toLowerCase()}`,
    params,
    slots: surface,
    build(p) {
      const { spec, y } = geometry(p);
      return [{ key: "body", name, meshes: [{ slot: "surface", geometry: spec, position: [0, y, 0] }] }];
    },
  };
}

const size = (value: number): [number, number, number] => [1, 20_000, value];

export const primitives: TemplateDef[] = [
  primitive("box", "Box", [...footprint(size(400), size(400), size(400)), length("radius", "Corner radius", 0, 200, 8)], (p) => ({
    spec: { type: "box", size: [num(p, "width"), num(p, "height"), num(p, "depth")], radius: Math.min(num(p, "radius"), Math.min(num(p, "width"), num(p, "height"), num(p, "depth")) / 2 - 0.01) },
    y: num(p, "height") / 2,
  })),
  primitive("cylinder", "Cylinder", [length("width", "Diameter", ...size(300), 0), length("height", "Height", ...size(450), 1)], (p) => ({
    spec: { type: "cylinder", top: num(p, "width") / 2, bottom: num(p, "width") / 2, height: num(p, "height"), segments: 72, bevel: Math.min(3, num(p, "width") / 12, num(p, "height") / 12) },
    y: num(p, "height") / 2,
  })),
  primitive("cone", "Cone", [length("width", "Diameter", ...size(320), 0), length("height", "Height", ...size(420), 1)], (p) => ({
    spec: { type: "cylinder", top: 0, bottom: num(p, "width") / 2, height: num(p, "height"), segments: 72 },
    y: num(p, "height") / 2,
  })),
  primitive("sphere", "Sphere", [length("width", "Diameter", ...size(360), 0)], (p) => ({
    spec: { type: "sphere", radius: num(p, "width") / 2 },
    y: num(p, "width") / 2,
  })),
  primitive("panel", "Panel", [...footprint(size(900), size(18), size(500)), length("radius", "Corner radius", 0, 400, 12)], (p) => ({
    spec: { type: "slab", shape: "rect", size: [num(p, "width"), num(p, "height"), num(p, "depth")], corner: Math.min(num(p, "radius"), Math.min(num(p, "width"), num(p, "depth")) / 2 - 0.01), bevel: Math.min(2, num(p, "height") / 6) },
    y: 0,
  })),
];
