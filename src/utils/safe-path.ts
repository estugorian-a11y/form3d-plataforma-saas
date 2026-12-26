/** Accepts only paths within this site, so a crafted link cannot send someone elsewhere after signing in. */
export function safeNextPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || /[\\\u0000-\u001f]/.test(value)) return null;
  const url = new URL(value, "http://internal.invalid");
  return url.origin === "http://internal.invalid" ? url.pathname + url.search + url.hash : null;
}
