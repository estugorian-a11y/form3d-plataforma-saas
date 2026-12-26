/** Template names without their geometry code, so list pages do not load the 3D library. A test keeps this in step with it. */
export const TEMPLATE_CARDS = [
  { id: "sofa", name: "Sofa", industry: "Furniture", description: "Modular lounge sofa with interchangeable arms, legs and cushions." },
  { id: "chair", name: "Dining chair", industry: "Furniture", description: "Solid wood chair with a bent back, an upholstered seat and visible hardware." },
  { id: "table", name: "Table", industry: "Furniture", description: "Dining, meeting or side table with a choice of top shape and base." },
  { id: "shelving", name: "Shelving system", industry: "Furniture", description: "Modular storage. Columns and rows adapt to the overall size." },
  { id: "lamp", name: "Floor lamp", industry: "Furniture", description: "Arched reading lamp with a weighted base and three shade profiles." },
  { id: "speaker", name: "Wireless speaker", industry: "Electronics", description: "Tabletop speaker with a removable grille and a machined volume dial." },
  { id: "watch", name: "Wristwatch", industry: "Fashion", description: "Three-hand watch with interchangeable straps, dials and case finishes." },
  { id: "bottle", name: "Cosmetics bottle", industry: "Consumer products", description: "Refillable bottle with a choice of closures and a wraparound label." },
  { id: "wheel", name: "Alloy wheel", industry: "Automotive", description: "Forged wheel with adjustable spoke count, width and tyre profile." },
  { id: "window", name: "Casement window", industry: "Architecture", description: "Made-to-measure window with configurable panes, glazing bars and sill." },
] as const;
