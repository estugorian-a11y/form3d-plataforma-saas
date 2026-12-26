/** Answers to "What do you want to create?" and the template that best shows each one. */
export const FOCUS_AREAS = ["Furniture", "Architecture", "Automotive", "Consumer products", "Industrial", "Fashion", "Electronics", "Other"] as const;
export type FocusArea = (typeof FOCUS_AREAS)[number];

export const FOCUS_TEMPLATE: Record<FocusArea, string> = {
  Furniture: "sofa",
  Architecture: "window",
  Automotive: "wheel",
  "Consumer products": "bottle",
  Industrial: "shelving",
  Fashion: "watch",
  Electronics: "speaker",
  Other: "table",
};
