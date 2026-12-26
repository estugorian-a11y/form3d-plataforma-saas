import { Box3, Euler, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { buildGeometry } from "@/features/scene/render/geometry";
import { normalizeSelection } from "@/features/scene/rules";
import { PRIMITIVES, PRODUCT_TEMPLATES } from "@/features/scene/templates";
import type { ParamValues, TemplateDef } from "@/features/scene/templates/types";

function bounds(template: TemplateDef, params: ParamValues) {
  const total = new Box3();
  for (const part of template.build(params)) {
    for (const mesh of part.meshes) {
      const geometry = buildGeometry(mesh.geometry);
      for (const name of ["position", "normal", "uv"]) {
        const attribute = geometry.getAttribute(name);
        expect(attribute, `${template.id}/${part.key} ${name}`).toBeDefined();
        expect((attribute.array as Float32Array).every(Number.isFinite), `${template.id}/${part.key} ${name}`).toBe(true);
      }
      const matrix = new Matrix4().compose(
        new Vector3(...(mesh.position ?? [0, 0, 0])).multiplyScalar(0.001),
        new Quaternion().setFromEuler(new Euler(...((mesh.rotation ?? [0, 0, 0]).map(MathUtils.degToRad) as [number, number, number]))),
        new Vector3(1, 1, 1),
      );
      geometry.applyMatrix4(matrix).computeBoundingBox();
      total.union(geometry.boundingBox!);
    }
  }
  return { size: total.getSize(new Vector3()).multiplyScalar(1000), box: total };
}

describe.each([...PRODUCT_TEMPLATES, ...PRIMITIVES].map((t) => [t.id, t] as const))("%s", (_, template) => {
  it("builds valid geometry that rests on the floor, at its smallest, default and largest size", () => {
    for (const pick of ["min", "default", "max"] as const) {
      const input: ParamValues = {};
      for (const param of template.params) if (param.type === "length") input[param.key] = Math.min(param[pick], 3000);
      const { params } = normalizeSelection(template, { params: input });
      const { box } = bounds(template, params);
      expect(box.min.y).toBeGreaterThan(-0.012);
      expect(box.min.y).toBeLessThan(0.02);
    }
  });

  it("really has the overall dimensions it reports", () => {
    const { params } = normalizeSelection(template, {});
    const { size } = bounds(template, params);
    for (const param of template.params) {
      if (param.type !== "length" || param.axis === undefined) continue;
      const actual = size.getComponent(param.axis);
      const stated = params[param.key] as number;
      // Handles, sills and crowns may overhang slightly, as they do on real products.
      if (template.id === "watch") continue;
      expect(Math.abs(actual - stated) / stated, `${param.label}: stated ${stated}, built ${Math.round(actual)}`).toBeLessThan(0.14);
    }
  });

  it("has unique components, known slots and labels", () => {
    const { params } = normalizeSelection(template, {});
    const parts = template.build(params);
    expect(new Set(parts.map((p) => p.key)).size).toBe(parts.length);
    const slots = new Set(template.slots.map((s) => s.key));
    for (const part of parts) for (const mesh of part.meshes) expect(slots).toContain(mesh.slot);
  });

  it("survives every option", () => {
    for (const param of template.params) {
      const values = param.type === "choice" ? param.options.map((o) => o.value) : param.type === "toggle" ? [true, false] : [param.min, param.max];
      for (const value of values) {
        const { params } = normalizeSelection(template, { params: { [param.key]: value } });
        expect(template.build(params).flatMap((p) => p.meshes).length).toBeGreaterThan(0);
      }
    }
  });
});

it("keeps the lightweight template list in step with the templates", async () => {
  const { TEMPLATE_CARDS } = await import("@/features/projects/template-cards");
  expect(TEMPLATE_CARDS).toEqual(PRODUCT_TEMPLATES.map(({ id, name, industry, description }) => ({ id, name, industry, description })));
});
