import { NodeIO } from "@gltf-transform/core";
import { getBounds } from "@gltf-transform/functions";
import { describe, expect, it } from "vitest";
import { scaleGlb } from "@/features/library/glb";
import { PRODUCT_TEMPLATES } from "@/features/scene/templates";
import { templateToGlb } from "@/server/generation/test-provider";

describe("GLB", () => {
  it("exports a product at its real size, and rescales it without touching geometry", async () => {
    const { glb, stats } = await templateToGlb(PRODUCT_TEMPLATES.find((t) => t.id === "table")!);
    for (const [i, mm] of [2000, 740, 950].entries()) expect(Math.abs(stats.size[i]! - mm)).toBeLessThan(5);
    const scaled = scaleGlb(glb, 0.001);
    const document = await new NodeIO().readBinary(scaled);
    const { min, max } = getBounds(document.getRoot().listScenes()[0]!);
    expect(max[0] - min[0]).toBeCloseTo(0.002, 5);
    expect(scaleGlb(glb, 1)).toBe(glb);
  });
});
