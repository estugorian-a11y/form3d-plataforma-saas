import "server-only";
import { cookies } from "next/headers";
import { getSessionUser } from "../auth/session";
import { findActiveLink, unlockCookie, type Visitor } from "../services/share";

/** What we know about whoever opened a share link: their account, and whether they entered its password. */
export async function currentVisitor(token: string): Promise<Visitor> {
  const [user, link, jar] = await Promise.all([getSessionUser(), findActiveLink(token), cookies()]);
  return { userId: user?.id ?? null, proof: link ? jar.get(unlockCookie(link.id))?.value : undefined };
}
