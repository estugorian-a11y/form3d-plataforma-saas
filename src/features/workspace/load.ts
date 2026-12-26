import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { requirePageUser } from "@/server/auth/session";
import { getMembership } from "@/server/authz";

/** Everything a workspace page needs to know about who is looking. Cached per request, so layout and page can both call it. */
export const loadWorkspace = cache(async (slug: string) => {
  const user = await requirePageUser(`/w/${slug}`);
  const membership = await getMembership(user.id, slug);
  if (!membership) notFound();
  const { actor, workspace } = membership;
  return { user, actor, workspace };
});
