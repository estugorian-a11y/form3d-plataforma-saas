import "server-only";
import { Document, NodeIO } from "@gltf-transform/core";
import { Euler, Matrix4, Quaternion, Vector3, Box3, MathUtils } from "three";
import { buildGeometry, MM } from "@/features/scene/render/geometry";
import { PRODUCT_TEMPLATES } from "@/features/scene/templates";
import { normalizeSelection } from "@/features/scene/rules";
import type { TemplateDef } from "@/features/scene/templates/types";
import type { GenerationProvider } from "./types";

/** Writes a parametric product as a binary glTF, one mesh per component. */
export async function templateToGlb(template: TemplateDef) {
  const { params, slots } = normalizeSelection(template, {});
  const document = new Document();
  const buffer = document.createBuffer();
  const scene = document.createScene(template.name);
  const bounds = new Box3();
  let triangles = 0;
  const parts = template.build(params);
  for (const part of parts) {
    const group = document.createNode(part.name);
    scene.addChild(group);
    for (const mesh of part.meshes) {
      const geometry = buildGeometry(mesh.geometry);
      const spec = slots[mesh.slot]!;
      const [r, g, b] = [1, 3, 5].map((i) => (parseInt(spec.color.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number];
      const material = document.createMaterial(spec.name).setBaseColorFactor([r, g, b, 1]).setRoughnessFactor(spec.roughness).setMetallicFactor(spec.metalness);
      const primitive = document.createPrimitive().setMaterial(material);
      for (const [semantic, name, type] of [["POSITION", "position", "VEC3"], ["NORMAL", "normal", "VEC3"], ["TEXCOORD_0", "uv", "VEC2"]] as const) {
        const attribute = geometry.getAttribute(name);
        primitive.setAttribute(semantic, document.createAccessor().setType(type).setArray(new Float32Array(attribute.array)).setBuffer(buffer));
      }
      if (geometry.index) primitive.setIndices(document.createAccessor().setType("SCALAR").setArray(new Uint32Array(geometry.index.array)).setBuffer(buffer));
      triangles += (geometry.index?.count ?? geometry.getAttribute("position").count) / 3;
      const rotation = new Quaternion().setFromEuler(new Euler(...((mesh.rotation ?? [0, 0, 0]).map(MathUtils.degToRad) as [number, number, number])));
      const position = new Vector3(...(mesh.position ?? [0, 0, 0])).multiplyScalar(MM);
      const node = document
        .createNode(part.name)
        .setMesh(document.createMesh(part.name).addPrimitive(primitive))
        .setTranslation(position.toArray())
        .setRotation(rotation.toArray() as [number, number, number, number]);
      group.addChild(node);
      geometry.computeBoundingBox();
      bounds.union(geometry.boundingBox!.applyMatrix4(new Matrix4().compose(position, rotation, new Vector3(1, 1, 1))));
    }
  }
  const size = bounds.getSize(new Vector3()).multiplyScalar(1000).toArray().map(Math.round) as [number, number, number];
  return { glb: await new NodeIO().writeBinary(document), stats: { size, triangles: Math.round(triangles), parts: parts.length } };
}

/** Exercises the whole generation flow without a vendor. Returns a library product, and says so everywhere it appears. */
export const testProvider: GenerationProvider = {
  id: "test",
  name: "Test provider",
  test: true,
  start: async () => ({ jobId: String(Date.now()) }),
  async poll(jobId, prompt) {
    if (Date.now() - Number(jobId) < 1500) return { status: "running" };
    const text = prompt.toLowerCase();
    const template = PRODUCT_TEMPLATES.find((t) => text.includes(t.noun)) ?? PRODUCT_TEMPLATES[1]!;
    return { status: "succeeded", ...(await templateToGlb(template)) };
  },
};
