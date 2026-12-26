import type { Metadata } from "next";
import { ModelLibrary } from "@/features/library/model-library";
import { Page } from "@/features/shell/page";
import { loadWorkspace } from "@/features/workspace/load";
import { listModels } from "@/server/services/library";

export const metadata: Metadata = { title: "Models" };

export default async function ModelsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ upload?: string }> }) {
  const { actor, user } = await loadWorkspace((await params).slug);
  const models = await listModels(actor);
  return (
    <Page title="Models" description="3D files your team can use in any project.">
      <ModelLibrary models={models} unit={user.unit} openPicker={Boolean((await searchParams).upload)} />
    </Page>
  );
}
