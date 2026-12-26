import type { ReactNode } from "react";
import { Document } from "@/components/document";
import { Toaster } from "@/components/ui/toast";
import { baseMetadata } from "@/lib/metadata";

export const metadata = { ...baseMetadata, robots: { index: false } };

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <Document className="bg-surface">
      {children}
      <Toaster />
    </Document>
  );
}
