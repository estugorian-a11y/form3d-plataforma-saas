import type { Metadata } from "next";
import { Onboarding } from "@/features/onboarding/onboarding";
import { requirePageUser } from "@/server/auth/session";
import { listWorkspaces } from "@/server/services/workspaces";

export const metadata: Metadata = { title: "Set up your workspace" };

export default async function Page() {
  const user = await requirePageUser("/onboarding");
  const existing = await listWorkspaces(user.id);
  return <Onboarding firstName={user.name.split(" ")[0]!} returning={existing.length > 0} />;
}
