import "server-only";
import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db/client";
import { env } from "@/lib/env";
import { randomToken, verifyPassword } from "../crypto";
import { clearRateLimit, rateLimit } from "../rate-limit";
import { adapter } from "./adapter";
import { oauthProviders } from "./providers";

declare module "next-auth" {
  interface Session {
    /** Id of the row in Session that must still exist for this cookie to be valid. */
    sid: string;
    user: { id: string } & DefaultSession["user"];
  }
}

export const SESSION_DAYS = 30;

class RateLimitedSignin extends CredentialsSignin {
  override code = "rate_limited";
}

const credentialsSchema = z.object({ email: z.email().max(254), password: z.string().min(1).max(200) });

export async function clientIp(): Promise<string> {
  const list = await headers();
  return list.get("x-forwarded-for")?.split(",")[0]?.trim() || list.get("x-real-ip") || "unknown";
}

export const { handlers, auth, signIn, signOut } = NextAuth(() => ({
  adapter,
  secret: env().AUTH_SECRET,
  trustHost: true,
  session: { strategy: "jwt", maxAge: SESSION_DAYS * 86_400 },
  pages: { signIn: "/login", error: "/login", newUser: "/onboarding" },
  providers: [
    ...oauthProviders(),
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(input) {
        const parsed = credentialsSchema.safeParse(input);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase();
        const accountKey = `login:account:${email}`;
        try {
          await rateLimit(`login:ip:${await clientIp()}`, 30, 600);
          await rateLimit(accountKey, 8, 600);
        } catch {
          throw new RateLimitedSignin();
        }
        const user = await db.user.findUnique({ where: { email } });
        if (!(await verifyPassword(parsed.data.password, user?.passwordHash)) || !user) return null;
        await clearRateLimit(accountKey);
        return { id: user.id, name: user.name, email: user.email, image: user.image };
      },
    }),
  ],
  callbacks: {
    signIn({ account, profile }) {
      // Refuse an address the provider has not verified, so it cannot be used to claim someone else's.
      if (account?.provider === "google") return profile?.email_verified === true;
      return true;
    },
    async jwt({ token, user }) {
      if (user?.id) {
        const session = await db.session.create({
          data: {
            userId: user.id,
            sessionToken: randomToken(),
            expires: new Date(Date.now() + SESSION_DAYS * 86_400_000),
            userAgent: (await headers()).get("user-agent")?.slice(0, 300),
          },
        });
        return { sub: user.id, sid: session.id };
      }
      return token;
    },
    session({ session, token }) {
      return { ...session, sid: String(token.sid ?? ""), user: { ...session.user, id: token.sub ?? "" } };
    },
  },
  events: {
    async signOut(message) {
      if ("token" in message && message.token?.sid) await db.session.deleteMany({ where: { id: String(message.token.sid) } });
    },
  },
}));
