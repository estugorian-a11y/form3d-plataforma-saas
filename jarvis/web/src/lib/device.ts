export type Device = "mac" | "ipad" | "other";

/**
 * Safari en iPad se presenta como un Mac, así que aquí ambos cuentan como permitidos. El navegador los distingue
 * después con `isIPad`. El dato se puede falsear: la protección real es la entrada con Google.
 */
export function deviceFromUserAgent(ua: string): Device {
  if (/iPad/.test(ua)) return "ipad";
  if (/iPhone|iPod|Android|Windows/.test(ua)) return "other";
  return /Macintosh/.test(ua) ? "mac" : "other";
}

/** Solo en el navegador: los Mac no tienen pantalla táctil. */
export function isIPad(): boolean {
  return deviceFromUserAgent(navigator.userAgent) === "ipad" || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}
