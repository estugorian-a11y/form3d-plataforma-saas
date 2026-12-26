import type { Metadata } from "next";
import { SharedLinks } from "@/features/share/shared-links";
import { Page } from "@/features/shell/page";
import { loadWorkspace } from "@/features/workspace/load";
import { appUrl } from "@/lib/env";
import { listWorkspaceShares } from "@/server/services/share";

export const metadata: Metadata = { title: "Shared" };

export default async function SharedPage({ params }: { params: Promise<{ slug: string }> }) {
  const { actor } = await loadWorkspace((await params).slug);
  return (
    <Page title="Shared" description="Links that work right now, for people inside and outside your workspace.">
      <SharedLinks links={await listWorkspaceShares(actor)} origin={appUrl()} />
    </Page>
  );
}
