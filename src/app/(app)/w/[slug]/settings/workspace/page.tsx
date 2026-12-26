import type { Metadata } from "next";
import { DeleteWorkspace, WorkspaceForm } from "@/features/settings/forms";
import { SettingsSection } from "@/features/settings/section";
import type { LengthUnit } from "@/features/scene/units";
import { loadWorkspace } from "@/features/workspace/load";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { title: "Workspace settings" };

export default async function WorkspaceSettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { actor, workspace } = await loadWorkspace((await params).slug);
  return (
    <>
      <SettingsSection title="Workspace" description={can(actor.role, "workspace:update") ? "Visible to everyone in it." : "Only admins can change these."}>
        <WorkspaceForm workspace={{ name: workspace.name, slug: workspace.slug, industry: workspace.industry ?? "", unit: workspace.defaultUnit.toLowerCase() as LengthUnit }} />
      </SettingsSection>
      {can(actor.role, "workspace:delete") && (
        <SettingsSection title="Delete workspace" description="Removes all of its data permanently.">
          <DeleteWorkspace />
        </SettingsSection>
      )}
    </>
  );
}
