import type { ReactNode } from "react";
import { Document } from "@/components/document";
import { Toaster } from "@/components/ui/toast";
import { baseMetadata } from "@/lib/metadata";
import { getSessionUser } from "@/server/auth/session";

export const metadata = { ...baseMetadata, robots: { index: false } };

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  return (
    <Document theme={user?.theme ?? "system"}>
      {children}
      <Toaster />
    </Document>
  );
}
