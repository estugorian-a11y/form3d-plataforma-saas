import type { OAuthProviderId } from "@/server/auth/providers";

/** Marks required by each provider's sign-in guidelines. */
export function ProviderIcon({ provider }: { provider: OAuthProviderId }) {
  if (provider === "google") {
    return (
      <svg viewBox="0 0 18 18" aria-hidden>
        <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
        <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.7H.96v2.33A9 9 0 0 0 9 18z" />
        <path fill="#FBBC05" d="M3.96 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3-2.33z" />
        <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.95l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
      </svg>
    );
  }
  if (provider === "apple") {
    return (
      <svg viewBox="0 0 18 18" aria-hidden fill="currentColor">
        <path d="M14.9 6.14c-.1.08-1.93 1.1-1.93 3.38 0 2.64 2.32 3.57 2.39 3.6-.01.05-.37 1.27-1.22 2.51-.76 1.1-1.56 2.19-2.77 2.19-1.21 0-1.52-.7-2.92-.7-1.36 0-1.85.72-2.96.72-1.1 0-1.88-1.01-2.77-2.26C1.69 14.1.86 11.8.86 9.62c0-3.5 2.28-5.36 4.52-5.36 1.19 0 2.18.78 2.93.78.71 0 1.82-.83 3.18-.83.51 0 2.36.05 3.41 1.93zM10.7 2.87c.56-.66.95-1.58.95-2.5 0-.13-.01-.26-.03-.37-.91.04-1.99.6-2.64 1.36-.51.58-.99 1.5-.99 2.43 0 .14.02.28.03.33.06.01.15.02.25.02.81 0 1.84-.54 2.43-1.27z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 18 18" aria-hidden>
      <path fill="#F25022" d="M1 1h7.6v7.6H1z" />
      <path fill="#7FBA00" d="M9.4 1H17v7.6H9.4z" />
      <path fill="#00A4EF" d="M1 9.4h7.6V17H1z" />
      <path fill="#FFB900" d="M9.4 9.4H17V17H9.4z" />
    </svg>
  );
}
