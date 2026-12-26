import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db/client";

const isDev = process.env.NODE_ENV === "development";

/** Pages that are the same for everyone are prerendered, so they cannot carry a per-request nonce. */
const STATIC_PAGES = new Set(["/", "/help", "/security", "/privacy", "/docs/api"]);

/** Origins that files are uploaded to and served from when storage is external. */
function storageOrigin(): string {
  const { STORAGE_DRIVER, S3_ENDPOINT } = process.env;
  return STORAGE_DRIVER === "s3" && S3_ENDPOINT && URL.canParse(S3_ENDPOINT) ? new URL(S3_ENDPOINT).origin : "";
}

function policy({ nonce, ancestors }: { nonce: string | null; ancestors: string }): string {
  const storage = storageOrigin();
  // Draco and Meshopt decoders are WebAssembly, and Draco runs in a worker created from a blob.
  const scripts = nonce ? `'nonce-${nonce}' 'strict-dynamic'` : "'unsafe-inline'";
  return [
    "default-src 'self'",
    `script-src 'self' ${scripts} 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
    "worker-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${storage}`,
    "font-src 'self'",
    `connect-src 'self' blob: data: ${storage}${isDev ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.stripe.com https://billing.stripe.com https://accounts.google.com https://appleid.apple.com https://login.microsoftonline.com",
    `frame-ancestors ${ancestors}`,
  ].join("; ");
}

/** Which sites may frame an embed. An empty list on the link means any site. */
async function embedAncestors(token: string): Promise<string> {
  const link = await db.shareLink.findUnique({ where: { token }, select: { allowEmbed: true, allowedDomains: true, revokedAt: true } }).catch(() => null);
  if (!link?.allowEmbed || link.revokedAt) return "'none'";
  if (!link.allowedDomains.length) return "*";
  return ["'self'", ...link.allowedDomains.flatMap((domain) => (domain.startsWith("localhost") ? [`http://${domain}`] : [`https://${domain}`]))].join(" ");
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const embed = /^\/embed\/([\w-]+)$/.exec(pathname);
  const nonce = STATIC_PAGES.has(pathname) ? null : Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const value = policy({ nonce, ancestors: embed ? await embedAncestors(embed[1]!) : "'none'" });
  const headers = new Headers(request.headers);
  // Next.js reads the nonce from this header and adds it to its own scripts.
  if (nonce) headers.set("content-security-policy", value);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("content-security-policy", value);
  if (!embed) response.headers.set("x-frame-options", "DENY");
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|decoders|templates|embed\\.js|icon\\.svg|.*\\.(?:webp|png|svg|wasm)$).*)",
      missing: [{ type: "header", key: "next-router-prefetch" }],
    },
  ],
};
