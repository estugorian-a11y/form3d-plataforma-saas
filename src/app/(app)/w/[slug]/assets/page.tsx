import type { Metadata } from "next";
import { AssetBrowser } from "@/features/library/asset-browser";
import { Page } from "@/features/shell/page";
import { loadWorkspace } from "@/features/workspace/load";
import { listAssets, storageUsed } from "@/server/services/assets";
import { formatBytes } from "@/utils/format";

export const metadata: Metadata = { title: "Assets" };

export default async function AssetsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { actor } = await loadWorkspace((await params).slug);
  const [assets, used] = await Promise.all([listAssets(actor), storageUsed(actor.workspaceId)]);
  return (
    <Page title="Assets" description={`Every file in this workspace. ${formatBytes(used)} of ${formatBytes(actor.plan.limits.storage)} used, including thumbnails.`}>
      <AssetBrowser assets={assets} />
    </Page>
  );
}
