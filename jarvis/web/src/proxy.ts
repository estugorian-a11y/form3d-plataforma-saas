import { NextResponse, type NextRequest } from "next/server";
import { deviceFromUserAgent } from "@/lib/device";

const isDev = process.env.NODE_ENV === "development";
const YOUTUBE = "https://www.youtube-nocookie.com https://www.youtube.com";

function policy(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self'${isDev ? " ws:" : ""}`,
    `frame-src ${YOUTUBE}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://accounts.google.com",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function proxy(request: NextRequest) {
  const allowed = deviceFromUserAgent(request.headers.get("user-agent") ?? "") !== "other";
  const blockedPage = request.nextUrl.pathname === "/no-disponible";
  if (allowed === blockedPage) return NextResponse.redirect(new URL(allowed ? "/" : "/no-disponible", request.url));

  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64");
  const value = policy(nonce);
  const headers = new Headers(request.headers);
  // Next.js lee el nonce de esta cabecera y lo añade a sus propios scripts.
  headers.set("content-security-policy", value);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("content-security-policy", value);
  return response;
}

export const config = {
  matcher: [{ source: "/((?!api|_next/static|_next/image|.*\\.(?:png|svg|js|webmanifest)$).*)", missing: [{ type: "header", key: "next-router-prefetch" }] }],
};
