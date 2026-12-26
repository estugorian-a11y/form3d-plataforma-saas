/** Everything that changes when the product is renamed. */
export const brand = {
  name: "FORM3D",
  tagline: "Configure your products in 3D.",
  description:
    "Turn a product into an interactive 3D configurator. Set dimensions, materials and components, save every variant, and put it on your own site.",
  /** Global exposed by the embed script and prefix of its data attributes and messages. */
  embedGlobal: "Form3D",
  embedPrefix: "form3d",
  apiKeyPrefix: "f3d",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "",
} as const;

export const supportHref = (subject: string) =>
  brand.supportEmail ? `mailto:${brand.supportEmail}?subject=${encodeURIComponent(subject)}` : "/help";
