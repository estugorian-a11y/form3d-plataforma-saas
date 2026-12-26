import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { Document } from "@/components/document";

/** Tools used while building the product. Absent from production. */
export default function InternalLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Document>{children}</Document>;
}
