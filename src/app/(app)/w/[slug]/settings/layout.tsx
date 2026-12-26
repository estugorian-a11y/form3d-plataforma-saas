import type { ReactNode } from "react";
import { SettingsNav } from "@/features/settings/settings-nav";
import { Page } from "@/features/shell/page";

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <Page title="Settings" narrow>
      <SettingsNav />
      {children}
    </Page>
  );
}
