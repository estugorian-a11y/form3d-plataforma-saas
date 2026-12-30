import "server-only";
import { cache } from "react";
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { env } from "./env";
import { isOwner } from "./owner";

/** Sin tabla de usuarios: la sesión es una cookie cifrada y solo se crea para el propietario. */
export const { handlers, auth, signIn, signOut } = NextAuth(() => ({
  secret: env.authSecret(),
  trustHost: true,
  session: { strategy: "jwt", maxAge: 30 * 86_400 },
  pages: { signIn: "/entrar", error: "/entrar" },
  // Solo identidad. No pide acceso a Gmail ni a nada más.
  providers: [Google({ ...env.google(), authorization: { params: { scope: "openid email profile", prompt: "select_account" } } })],
  callbacks: {
    signIn: ({ profile }) => isOwner(profile?.email, profile?.email_verified, env.owner()),
  },
}));

/** Se comprueba en cada petición, así que cambiar OWNER_EMAIL invalida las sesiones anteriores. */
export const getOwner = cache(async (): Promise<{ email: string } | null> => {
  const email = (await auth())?.user?.email;
  // El correo ya se verificó al crear la sesión, y la cookie va cifrada con AUTH_SECRET.
  return isOwner(email, true, env.owner()) ? { email: email! } : null;
});
