import { z } from "zod";
import { hexColor, materialSpecSchema } from "../materials/spec";
import { findTemplate } from "../templates";
import { normalizeSelection } from "../rules";

const finite = z.number().finite();
const id = z.string().min(1).max(64).regex(/^[\w-]+$/);
const vec3 = z.tuple([finite, finite, finite]);

/** Position in millimetres, rotation in degrees. */
export const transformSchema = z.object({ position: vec3, rotation: vec3, scale: vec3 });

export const partOverrideSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  hidden: z.boolean().optional(),
  locked: z.boolean().optional(),
  material: materialSpecSchema.optional(),
  transform: transformSchema.optional(),
});

export const sourceSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("template"),
    templateId: z.string().max(64),
    params: z.record(z.string().max(40), z.union([finite, z.string().max(40), z.boolean()])),
    slots: z.record(z.string().max(40), materialSpecSchema),
  }),
  z.object({
    type: z.literal("model"),
    modelId: id,
    versionId: id,
    assetId: id,
    /** Natural bounding box in millimetres. */
    size: vec3,
  }),
  z.object({ type: z.literal("group") }),
]);

export const sceneObjectSchema = z.object({
  id,
  name: z.string().min(1).max(120),
  parentId: id.nullable(),
  visible: z.boolean(),
  locked: z.boolean(),
  transform: transformSchema,
  source: sourceSchema,
  parts: z.record(z.string().max(200), partOverrideSchema),
});

export const ENVIRONMENTS = ["studio", "soft", "contrast", "daylight"] as const;
export const SHADOW_QUALITIES = ["low", "medium", "high"] as const;

export const lightingSchema = z.object({
  environment: z.enum(ENVIRONMENTS),
  environmentIntensity: z.number().min(0).max(3),
  keyIntensity: z.number().min(0).max(6),
  /** Degrees around the product, 0 is straight ahead. */
  keyAngle: z.number().min(-180).max(180),
  fillIntensity: z.number().min(0).max(4),
  background: hexColor,
  shadows: z.boolean(),
  shadowQuality: z.enum(SHADOW_QUALITIES),
});

export const cameraSchema = z.object({ position: vec3, target: vec3, fov: z.number().min(12).max(90) });

export const renderingSchema = z.object({
  antialias: z.boolean(),
  resolution: z.number().min(0.5).max(3),
  ambientOcclusion: z.boolean(),
  /** Swap distant imported meshes for simplified ones. */
  lod: z.boolean(),
  /** Largest texture edge uploaded to the GPU, in pixels. */
  maxTextureSize: z.union([z.literal(512), z.literal(1024), z.literal(2048), z.literal(4096)]),
});

export const sceneDocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    objects: z.array(sceneObjectSchema).max(500),
    lighting: lightingSchema,
    camera: cameraSchema.nullable(),
    rendering: renderingSchema,
  })
  .superRefine((doc, ctx) => {
    const byId = new Map(doc.objects.map((object) => [object.id, object]));
    if (byId.size !== doc.objects.length) ctx.addIssue({ code: "custom", message: "Object ids must be unique." });
    for (const object of doc.objects) {
      if (object.source.type === "template" && !findTemplate(object.source.templateId)) {
        ctx.addIssue({ code: "custom", message: `Unknown template "${object.source.templateId}".` });
      }
      const seen = new Set([object.id]);
      for (let parent = object.parentId; parent; parent = byId.get(parent)?.parentId ?? null) {
        const target = byId.get(parent);
        if (!target || target.source.type !== "group" || seen.has(parent)) {
          ctx.addIssue({ code: "custom", message: `Object "${object.name}" has an invalid parent.` });
          break;
        }
        seen.add(parent);
      }
    }
  });

export type Transform = z.infer<typeof transformSchema>;
export type PartOverride = z.infer<typeof partOverrideSchema>;
export type ObjectSource = z.infer<typeof sourceSchema>;
export type TemplateSource = Extract<ObjectSource, { type: "template" }>;
export type ModelSource = Extract<ObjectSource, { type: "model" }>;
export type SceneObject = z.infer<typeof sceneObjectSchema>;
export type Lighting = z.infer<typeof lightingSchema>;
export type CameraState = z.infer<typeof cameraSchema>;
export type Rendering = z.infer<typeof renderingSchema>;
export type SceneDocument = z.infer<typeof sceneDocumentSchema>;

/** Validates untrusted JSON and brings template selections in line with their rules. Throws ZodError. */
export function parseDocument(input: unknown): SceneDocument {
  const doc = sceneDocumentSchema.parse(input);
  return {
    ...doc,
    objects: doc.objects.map((object) => {
      if (object.source.type !== "template") return object;
      const template = findTemplate(object.source.templateId)!;
      return { ...object, source: { ...object.source, ...normalizeSelection(template, object.source) } };
    }),
  };
}
