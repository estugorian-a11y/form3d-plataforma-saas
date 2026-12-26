import type { Metadata } from "next";
import { db } from "@/db/client";
import { Notice } from "@/components/ui/feedback";
import { NotificationForm } from "@/features/settings/forms";
import { SettingsSection } from "@/features/settings/section";
import { loadWorkspace } from "@/features/workspace/load";
import { readPreferences } from "@/lib/notifications";
import { mailConfigured } from "@/server/mail";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { user } = await loadWorkspace((await params).slug);
  const { notificationPreferences } = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { notificationPreferences: true } });
  return (
    <SettingsSection title="Email" description={`Sent to ${user.email}. You are never notified about your own actions.`}>
      {!mailConfigured() && (
        <Notice tone="warning" className="mb-4">
          Email delivery is not configured on this deployment. Your choices are saved and apply once it is.
        </Notice>
      )}
      <NotificationForm preferences={readPreferences(notificationPreferences)} />
    </SettingsSection>
  );
}
