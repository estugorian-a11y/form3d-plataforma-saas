import { z } from "zod";

export const MATERIAL_CATEGORIES = ["fabric", "leather", "wood", "metal", "glass", "stone", "plastic", "rubber"] as const;
export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number];

export const PATTERNS = ["none", "wood", "weave", "boucle", "leather", "brushed", "stone"] as const;
export type SurfacePattern = (typeof PATTERNS)[number];

const unit = z.number().min(0).max(1);
export const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i, "Use a six digit hex colour.");

export const materialSpecSchema = z.object({
  category: z.enum(MATERIAL_CATEGORIES),
  /** Species or finish within the category, for example "oak" or "brushed". */
  variant: z.string().max(40),
  name: z.string().min(1).max(80),
  color: hexColor,
  roughness: unit,
  metalness: unit,
  opacity: z.number().min(0.05).max(1),
  clearcoat: unit,
  sheen: unit,
  pattern: z.enum(PATTERNS),
  textureScale: z.number().min(0.1).max(10),
  normalStrength: z.number().min(0).max(3),
  mapAssetId: z.string().max(64).nullable(),
  normalMapAssetId: z.string().max(64).nullable(),
});

export type MaterialSpec = z.infer<typeof materialSpecSchema>;
