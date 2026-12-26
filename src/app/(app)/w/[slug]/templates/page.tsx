import type { Metadata } from "next";
import { TemplateGallery } from "@/features/projects/template-gallery";
import { Page } from "@/features/shell/page";
import { loadWorkspace } from "@/features/workspace/load";
import { FOCUS_TEMPLATE, type FocusArea } from "@/lib/focus";

export const metadata: Metadata = { title: "Templates" };

export default async function TemplatesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { workspace } = await loadWorkspace((await params).slug);
  return (
    <Page title="Templates" description="Configurable products with real dimensions, components and materials. Start from one and adapt it to yours.">
      <TemplateGallery preferred={workspace.focus.map((area) => FOCUS_TEMPLATE[area as FocusArea])} />
    </Page>
  );
}
