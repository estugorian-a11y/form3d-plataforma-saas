import type { Metadata } from "next";
import { Page } from "@/features/shell/page";
import { TeamSection } from "@/features/team/team-section";
import { loadWorkspace } from "@/features/workspace/load";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ invite?: string }> }) {
  const { actor, workspace } = await loadWorkspace((await params).slug);
  return (
    <Page title="Team" description={`People with access to ${workspace.name}.`} narrow>
      <TeamSection actor={actor} inviting={Boolean((await searchParams).invite)} />
    </Page>
  );
}
