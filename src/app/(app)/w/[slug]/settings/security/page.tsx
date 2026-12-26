import type { Metadata } from "next";
import { Badge } from "@/components/ui/feedback";
import { PasswordForm, SessionList } from "@/features/settings/forms";
import { SettingsSection } from "@/features/settings/section";
import { loadWorkspace } from "@/features/workspace/load";
import { configuredProviders, OAUTH_PROVIDERS } from "@/server/auth/providers";
import { listAccounts, listSessions } from "@/server/services/account";

export const metadata: Metadata = { title: "Security" };

const NAMES = { google: "Google", apple: "Apple", "microsoft-entra-id": "Microsoft" } as const;

export default async function SecurityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { user } = await loadWorkspace((await params).slug);
  const [sessions, accounts] = await Promise.all([listSessions(user), listAccounts(user)]);
  const configured = configuredProviders();
  return (
    <>
      <SettingsSection title="Password" description={user.hasPassword ? "Changing it signs out your other devices." : "You sign in with a provider. A password gives you a second way in."}>
        <PasswordForm hasPassword={user.hasPassword} />
      </SettingsSection>
      <SettingsSection title="Sign-in methods" description="Connected the first time you use them.">
        <ul className="divide-y divide-line border-y border-line">
          <li className="flex items-center justify-between py-3">
            Email and password <Badge tone={user.hasPassword ? "success" : "neutral"}>{user.hasPassword ? "Active" : "Not set"}</Badge>
          </li>
          {OAUTH_PROVIDERS.map((id) => {
            const linked = accounts.some((account) => account.provider === id);
            return (
              <li key={id} className="flex items-center justify-between py-3">
                {NAMES[id]} <Badge tone={linked ? "success" : "neutral"}>{linked ? "Active" : configured[id] ? "Not used" : "Not configured"}</Badge>
              </li>
            );
          })}
        </ul>
      </SettingsSection>
      <SettingsSection title="Devices" description="Where you are signed in. Signing one out takes effect at once.">
        <SessionList sessions={sessions} />
      </SettingsSection>
    </>
  );
}
