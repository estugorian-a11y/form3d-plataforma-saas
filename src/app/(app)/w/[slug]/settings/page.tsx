import type { Metadata } from "next";
import { ProfileForm } from "@/features/settings/forms";
import { SettingsSection } from "@/features/settings/section";
import { loadWorkspace } from "@/features/workspace/load";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const { user } = await loadWorkspace((await params).slug);
  return (
    <SettingsSection title="Profile" description="These apply to you in every workspace.">
      <ProfileForm user={{ name: user.name, email: user.email, theme: user.theme, unit: user.unit }} />
    </SettingsSection>
  );
}
