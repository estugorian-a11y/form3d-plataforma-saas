import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { Document } from "@/components/document";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function GlobalNotFound() {
  return (
    <Document theme="system">
      <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <Logo />
        <h1 className="heading mt-10 text-2xl">This page does not exist</h1>
        <p className="mt-2 max-w-sm text-base text-ink-2">The address may be mistyped, or the page was moved.</p>
        <ButtonLink href="/" variant="primary" className="mt-6">
          Go to the start page
        </ButtonLink>
      </main>
    </Document>
  );
}
