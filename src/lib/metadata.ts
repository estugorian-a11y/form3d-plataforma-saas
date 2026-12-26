import type { Metadata } from "next";
import { brand } from "./brand";

export const baseMetadata: Metadata = {
  title: { default: brand.name, template: `%s · ${brand.name}` },
  description: brand.description,
  applicationName: brand.name,
};
