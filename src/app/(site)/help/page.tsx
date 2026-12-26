import type { Metadata } from "next";
import { HelpArticles } from "@/features/help/articles";
import { ArticlePage } from "@/features/landing/site-frame";
import { brand } from "@/lib/brand";

export const metadata: Metadata = { title: "Help" };

export default function HelpPage() {
  return (
    <ArticlePage title="Help" intro={brand.supportEmail ? `Answers to common questions. For anything else, write to ${brand.supportEmail}.` : "How the main parts of the product work."}>
      <HelpArticles />
    </ArticlePage>
  );
}
