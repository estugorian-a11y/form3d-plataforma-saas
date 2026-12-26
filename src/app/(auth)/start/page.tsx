import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requirePageUser } from "@/server/auth/session";
import { listWorkspaces } from "@/server/services/workspaces";

/** Where everyone lands after signing in: the last workspace they used, or onboarding. */
export default async function StartPage() {
  const user = await requirePageUser("/start");
  const workspaces = await listWorkspaces(user.id);
  if (!workspaces.length) redirect("/onboarding");
  const last = (await cookies()).get("workspace")?.value;
  redirect(`/w/${(workspaces.find((w) => w.slug === last) ?? workspaces[0]!).slug}`);
}
