import type { Metadata } from "next";
import { TeamSection } from "@/features/team/team-section";
import { loadWorkspace } from "@/features/workspace/load";

export const metadata: Metadata = { title: "Members" };

export default async function MembersPage({ params }: { params: Promise<{ slug: string }> }) {
  const { actor } = await loadWorkspace((await params).slug);
  return <TeamSection actor={actor} />;
}
