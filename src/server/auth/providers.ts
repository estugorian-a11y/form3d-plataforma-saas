import "server-only";
import { createPrivateKey, sign } from "node:crypto";
import type { Provider } from "next-auth/providers";
import Apple from "next-auth/providers/apple";
import Google from "next-auth/providers/google";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import { env } from "@/lib/env";

export const OAUTH_PROVIDERS = ["google", "apple", "microsoft-entra-id"] as const;
export type OAuthProviderId = (typeof OAUTH_PROVIDERS)[number];

/** Apple expects the client secret to be a short-lived JWT signed with the key from the developer portal. */
export function appleClientSecret(input: { teamId: string; keyId: string; clientId: string; privateKey: string }, now = Date.now()): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const issued = Math.floor(now / 1000);
  const payload = `${encode({ alg: "ES256", kid: input.keyId })}.${encode({
    iss: input.teamId,
    iat: issued,
    exp: issued + 3600,
    aud: "https://appleid.apple.com",
    sub: input.clientId,
  })}`;
  const key = createPrivateKey(input.privateKey.replaceAll("\\n", "\n"));
  return `${payload}.${sign("sha256", Buffer.from(payload), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}

/** Only providers with complete credentials are registered. */
export function oauthProviders(): Provider[] {
  const e = env();
  const providers: Provider[] = [];
  if (e.AUTH_GOOGLE_ID && e.AUTH_GOOGLE_SECRET) {
    providers.push(Google({ clientId: e.AUTH_GOOGLE_ID, clientSecret: e.AUTH_GOOGLE_SECRET }));
  }
  if (e.AUTH_APPLE_ID && e.AUTH_APPLE_TEAM_ID && e.AUTH_APPLE_KEY_ID && e.AUTH_APPLE_PRIVATE_KEY) {
    providers.push(
      Apple({
        clientId: e.AUTH_APPLE_ID,
        clientSecret: appleClientSecret({
          teamId: e.AUTH_APPLE_TEAM_ID,
          keyId: e.AUTH_APPLE_KEY_ID,
          clientId: e.AUTH_APPLE_ID,
          privateKey: e.AUTH_APPLE_PRIVATE_KEY,
        }),
      }),
    );
  }
  if (e.AUTH_MICROSOFT_ENTRA_ID_ID && e.AUTH_MICROSOFT_ENTRA_ID_SECRET) {
    providers.push(
      MicrosoftEntraID({
        clientId: e.AUTH_MICROSOFT_ENTRA_ID_ID,
        clientSecret: e.AUTH_MICROSOFT_ENTRA_ID_SECRET,
        issuer: e.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
      }),
    );
  }
  return providers;
}

export function configuredProviders(): Record<OAuthProviderId, boolean> {
  const e = env();
  return {
    google: Boolean(e.AUTH_GOOGLE_ID && e.AUTH_GOOGLE_SECRET),
    apple: Boolean(e.AUTH_APPLE_ID && e.AUTH_APPLE_TEAM_ID && e.AUTH_APPLE_KEY_ID && e.AUTH_APPLE_PRIVATE_KEY),
    "microsoft-entra-id": Boolean(e.AUTH_MICROSOFT_ENTRA_ID_ID && e.AUTH_MICROSOFT_ENTRA_ID_SECRET),
  };
}
