import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { AppError } from "@/lib/result";
import type { LengthUnit } from "@/features/scene/units";
import { auth } from ".";

export interface SessionUser {
  id: string;
  sessionId: string;
  name: string;
  email: string;
  emailVerified: boolean;
  hasPassword: boolean;
  theme: "light" | "dark" | "system";
  unit: LengthUnit;
}

/** The signed-in user, or null. Checks the session row, so revoking it takes effect on the next request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth();
  if (!session?.sid) return null;
  const row = await db.session.findUnique({ where: { id: session.sid }, include: { user: true } });
  if (!row || row.userId !== session.user.id || row.expires < new Date()) return null;
  if (Date.now() - row.lastSeenAt.getTime() > 5 * 60_000) {
    await db.session.updateMany({ where: { id: row.id }, data: { lastSeenAt: new Date() } });
  }
  const { user } = row;
  return {
    id: user.id,
    sessionId: row.id,
    name: user.name ?? user.email.split("@")[0]!,
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
    hasPassword: Boolean(user.passwordHash),
    theme: user.theme as SessionUser["theme"],
    unit: user.preferredUnit.toLowerCase() as LengthUnit,
  };
});

/** For server actions and route handlers. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AppError("UNAUTHENTICATED", "Your session has ended. Sign in again to continue.");
  return user;
}

/** For pages. Sends visitors to sign in and brings them back afterwards. */
export async function requirePageUser(returnTo: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  return user;
}
