import type { ReactNode } from "react";
import { Document } from "@/components/document";
import { baseMetadata } from "@/lib/metadata";

export const metadata = { ...baseMetadata, robots: { index: false } };

export default function ViewerLayout({ children }: { children: ReactNode }) {
  return <Document>{children}</Document>;
}
