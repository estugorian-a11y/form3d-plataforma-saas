/** Plain explanations of editor settings. Used by the built-in assistant and as inspector help. */
export const GLOSSARY: { terms: string[]; title: string; text: string }[] = [
  { terms: ["roughness", "rough", "shiny", "matte"], title: "Roughness", text: "How much a surface scatters light. 0 is a mirror-like polish, 1 is fully matte. Leather usually sits near 0.5, fabric above 0.9." },
  { terms: ["metalness", "metallic"], title: "Metalness", text: "Whether a surface reflects like metal. Use 1 for bare metal and 0 for everything else. Values between rarely look right, except for painted or dusty metal." },
  { terms: ["opacity", "transparent", "transparency"], title: "Opacity", text: "How much light passes through. For glass, lower values make it clearer while reflections stay visible." },
  { terms: ["normal map", "normal", "relief"], title: "Normal map", text: "An image that fakes small relief such as weave, grain or stitching without adding geometry. The strength control exaggerates or flattens it." },
  { terms: ["texture scale", "texture size"], title: "Texture scale", text: "The physical size of the pattern. 1 is real-world size, 2 makes the weave or grain twice as large." },
  { terms: ["clearcoat", "lacquer", "varnish"], title: "Clear coat", text: "A thin glossy layer over the base material, like lacquer on wood or a car's finish." },
  { terms: ["environment", "ambient light"], title: "Environment", text: "The studio surrounding the product. It provides reflections and most of the soft light. Raise it for a brighter, flatter look." },
  { terms: ["key light", "key"], title: "Key light", text: "The main light. It defines highlights and casts the shadow. Turn it around the product with the angle control." },
  { terms: ["fill light", "fill"], title: "Fill light", text: "A softer light from the opposite side that lifts dark areas. It casts no shadow." },
  { terms: ["shadow quality", "shadow", "shadows"], title: "Shadow quality", text: "Resolution of the cast shadow. High gives crisp contact with the floor and costs more on phones." },
  { terms: ["field of view", "fov", "lens"], title: "Field of view", text: "The angle the camera sees. Small values flatten perspective like a long lens, which suits products. Large values exaggerate depth." },
  { terms: ["ambient occlusion", "occlusion", "ao"], title: "Ambient occlusion", text: "Darkens creases and places where parts meet. It adds realism and is one of the more demanding effects on mobile devices." },
  { terms: ["lod", "level of detail"], title: "Level of detail", text: "Shows a simplified version of imported meshes when they are small on screen. Keep it on unless you notice shapes changing." },
  { terms: ["texture limit", "texture compression", "compression"], title: "Texture limit", text: "Images larger than this are scaled down before they reach the graphics card. 2048 px is sharp enough for most product pages." },
  { terms: ["resolution", "pixel"], title: "Resolution", text: "How many pixels are drawn per screen pixel. 1.5 looks sharp on high-density screens. Lower it if movement is not smooth." },
  { terms: ["anti-aliasing", "antialiasing", "jagged"], title: "Anti-aliasing", text: "Smooths jagged edges. The viewport restarts briefly when you change it." },
];

export const explain = (query: string) => {
  const text = query.toLowerCase();
  return GLOSSARY.flatMap((entry) => entry.terms.map((term) => ({ entry, term })))
    .filter(({ term }) => text.includes(term))
    .sort((a, b) => b.term.length - a.term.length)[0]?.entry;
};
