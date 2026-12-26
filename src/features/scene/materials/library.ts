import type { MaterialCategory, MaterialSpec } from "./spec";

export interface Swatch {
  name: string;
  color: string;
}

export interface MaterialVariant {
  id: string;
  label: string;
  spec: MaterialSpec;
  colors: Swatch[];
}

const base: MaterialSpec = {
  category: "plastic",
  variant: "matte",
  name: "Matte",
  color: "#d9dad8",
  roughness: 0.6,
  metalness: 0,
  opacity: 1,
  clearcoat: 0,
  sheen: 0,
  pattern: "none",
  textureScale: 1,
  normalStrength: 1,
  mapAssetId: null,
  normalMapAssetId: null,
};

function variant(
  category: MaterialCategory,
  id: string,
  label: string,
  spec: Partial<MaterialSpec>,
  colors: Swatch[],
): MaterialVariant {
  return { id, label, colors, spec: { ...base, ...spec, category, variant: id, name: label, color: colors[0]!.color } };
}

const FABRIC_COLORS: Swatch[] = [
  { name: "Oat", color: "#cfc6b4" },
  { name: "Stone", color: "#a5a39b" },
  { name: "Graphite", color: "#43474a" },
  { name: "Ink", color: "#1f2326" },
  { name: "Chalk", color: "#e8e5dc" },
  { name: "Moss", color: "#6b7257" },
  { name: "Petrol", color: "#2d5760" },
  { name: "Rust", color: "#9a5536" },
];

const LEATHER_COLORS: Swatch[] = [
  { name: "Cognac", color: "#7e4628" },
  { name: "Black", color: "#1f1d1c" },
  { name: "Chestnut", color: "#5c3524" },
  { name: "Sand", color: "#bfa585" },
  { name: "Off-white", color: "#dcd6c9" },
  { name: "Grey", color: "#77777a" },
];

const METAL_COLORS: Swatch[] = [
  { name: "Black", color: "#1c1d1f" },
  { name: "White", color: "#e9e9e6" },
  { name: "Grey", color: "#7d8184" },
  { name: "Brown", color: "#57473b" },
];

const PLASTIC_COLORS: Swatch[] = [
  { name: "White", color: "#eceae5" },
  { name: "Black", color: "#1d1f21" },
  { name: "Grey", color: "#8b8f92" },
  { name: "Sand", color: "#cbb99b" },
  { name: "Petrol", color: "#2d5760" },
  { name: "Clay", color: "#b0694d" },
];

/** What each category offers. Choosing a category determines which variants, and then which colours, are available. */
export const VARIANTS: Record<MaterialCategory, MaterialVariant[]> = {
  fabric: [
    variant("fabric", "wool", "Wool", { roughness: 0.94, sheen: 0.45, pattern: "weave" }, FABRIC_COLORS),
    variant("fabric", "boucle", "Bouclé", { roughness: 1, sheen: 0.6, pattern: "boucle", normalStrength: 1.4 }, [
      { name: "Chalk", color: "#e6e1d6" },
      ...FABRIC_COLORS.filter((c) => c.name !== "Chalk"),
    ]),
    variant("fabric", "linen", "Linen", { roughness: 0.9, sheen: 0.2, pattern: "weave", textureScale: 1.8 }, FABRIC_COLORS),
    variant("fabric", "velvet", "Velvet", { roughness: 0.72, sheen: 1, normalStrength: 0.3, pattern: "weave", textureScale: 0.5 }, [
      { name: "Petrol", color: "#1f4a53" },
      ...FABRIC_COLORS.filter((c) => c.name !== "Petrol"),
    ]),
  ],
  leather: [
    variant("leather", "aniline", "Aniline", { roughness: 0.48, clearcoat: 0.12, pattern: "leather" }, LEATHER_COLORS),
    variant("leather", "nappa", "Nappa", { roughness: 0.58, pattern: "leather", textureScale: 0.6, normalStrength: 0.5 }, LEATHER_COLORS),
    variant("leather", "suede", "Suede", { roughness: 0.96, sheen: 0.5, pattern: "boucle", textureScale: 0.3, normalStrength: 0.35 }, LEATHER_COLORS),
  ],
  wood: [
    variant("wood", "oak", "Oak", { roughness: 0.62, pattern: "wood" }, [
      { name: "Natural", color: "#c69f6c" },
      { name: "Bleached", color: "#dcc7a2" },
      { name: "Smoked", color: "#6e5138" },
    ]),
    variant("wood", "walnut", "Walnut", { roughness: 0.55, pattern: "wood" }, [
      { name: "Natural", color: "#6d4830" },
      { name: "Dark", color: "#43291b" },
    ]),
    variant("wood", "pine", "Pine", { roughness: 0.66, pattern: "wood", textureScale: 0.8 }, [
      { name: "Natural", color: "#ddb87f" },
      { name: "Whitewash", color: "#e6dcc8" },
    ]),
    variant("wood", "ash", "Ash", { roughness: 0.6, pattern: "wood", textureScale: 1.2 }, [
      { name: "Natural", color: "#d7bd94" },
      { name: "Black stained", color: "#252322" },
    ]),
  ],
  metal: [
    variant("metal", "powder", "Powder-coated", { roughness: 0.55, metalness: 0.35 }, METAL_COLORS),
    variant("metal", "aluminium", "Anodised aluminium", { roughness: 0.34, metalness: 1, pattern: "brushed", normalStrength: 0.4 }, [
      { name: "Silver", color: "#c9cccd" },
      { name: "Black", color: "#26282a" },
      { name: "Champagne", color: "#c6ac86" },
    ]),
    variant("metal", "steel", "Brushed steel", { roughness: 0.3, metalness: 1, pattern: "brushed" }, [
      { name: "Steel", color: "#b8bcbe" },
      { name: "Gunmetal", color: "#5a5f63" },
    ]),
    variant("metal", "brass", "Brass", { roughness: 0.24, metalness: 1 }, [
      { name: "Polished", color: "#c9a14e" },
      { name: "Aged", color: "#8d7040" },
    ]),
    variant("metal", "chrome", "Chrome", { roughness: 0.05, metalness: 1 }, [{ name: "Chrome", color: "#dfe2e4" }]),
  ],
  glass: [
    variant("glass", "clear", "Clear", { roughness: 0.02, opacity: 0.12 }, [
      { name: "Clear", color: "#ffffff" },
      { name: "Low iron", color: "#f2f7f6" },
    ]),
    variant("glass", "tinted", "Tinted", { roughness: 0.03, opacity: 0.35 }, [
      { name: "Smoke", color: "#5a6063" },
      { name: "Amber", color: "#8a4a14" },
      { name: "Green", color: "#4c7260" },
    ]),
    variant("glass", "frosted", "Frosted", { roughness: 0.55, opacity: 0.4 }, [{ name: "Frosted", color: "#eef3f3" }]),
  ],
  stone: [
    variant("stone", "marble", "Marble", { roughness: 0.22, clearcoat: 0.3, pattern: "stone" }, [
      { name: "White", color: "#ece9e4" },
      { name: "Black", color: "#2b2b2d" },
      { name: "Green", color: "#4a5a4e" },
    ]),
    variant("stone", "limestone", "Honed limestone", { roughness: 0.7, pattern: "stone", normalStrength: 0.4 }, [
      { name: "Limestone", color: "#cfc6b6" },
      { name: "Basalt", color: "#5d5e5e" },
    ]),
  ],
  plastic: [
    variant("plastic", "matte", "Matte", { roughness: 0.68 }, PLASTIC_COLORS),
    variant("plastic", "gloss", "Gloss", { roughness: 0.14, clearcoat: 0.8 }, PLASTIC_COLORS),
  ],
  rubber: [variant("rubber", "rubber", "Rubber", { roughness: 0.88 }, [{ name: "Black", color: "#1b1c1d" }, { name: "Grey", color: "#5b5e60" }])],
};

export const CATEGORY_LABELS: Record<MaterialCategory, string> = {
  fabric: "Fabric",
  leather: "Leather",
  wood: "Wood",
  metal: "Metal",
  glass: "Glass",
  stone: "Stone",
  plastic: "Plastic",
  rubber: "Rubber",
};

export const findVariant = (category: MaterialCategory, id: string) => VARIANTS[category].find((v) => v.id === id);

/** Looks up a library material. Throws on unknown ids because templates are code, not user input. */
export function material(category: MaterialCategory, variantId: string, colorName?: string): MaterialSpec {
  const found = findVariant(category, variantId);
  if (!found) throw new Error(`Unknown material ${category}/${variantId}`);
  if (!colorName) return found.spec;
  const swatch = found.colors.find((c) => c.name === colorName);
  if (!swatch) throw new Error(`Unknown colour ${colorName} for ${category}/${variantId}`);
  return { ...found.spec, color: swatch.color };
}

export function describeMaterial(spec: MaterialSpec): string {
  const found = findVariant(spec.category, spec.variant);
  if (!found) return spec.name;
  if (spec.name !== found.label) return spec.name;
  const swatch = found.colors.find((c) => c.color.toLowerCase() === spec.color.toLowerCase());
  if (swatch?.name === found.label) return found.label;
  return `${found.label}, ${swatch ? swatch.name : spec.color}`;
}

/** Starting points shown in the material editor. */
export const PRESETS: { id: string; label: string; spec: MaterialSpec }[] = [
  { id: "matte", label: "Matte", spec: material("plastic", "matte") },
  { id: "glossy", label: "Glossy", spec: material("plastic", "gloss") },
  { id: "metal", label: "Metal", spec: material("metal", "steel") },
  { id: "wood", label: "Wood", spec: material("wood", "oak") },
  { id: "glass", label: "Glass", spec: material("glass", "clear") },
  { id: "fabric", label: "Fabric", spec: material("fabric", "wool") },
];
