import type { ReactNode } from "react";
import { Document } from "@/components/document";
import { brand } from "@/lib/brand";
import { baseMetadata } from "@/lib/metadata";

export const metadata = { ...baseMetadata, title: { default: `${brand.name}: ${brand.tagline}`, template: `%s · ${brand.name}` } };

export default function SiteLayout({ children }: { children: ReactNode }) {
  return <Document className="scroll-smooth">{children}</Document>;
}
