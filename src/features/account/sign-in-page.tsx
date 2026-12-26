import Link from "next/link";
import { redirect } from "next/navigation";
import { brand } from "@/lib/brand";
import { env } from "@/lib/env";
import { configuredProviders, OAUTH_PROVIDERS } from "@/server/auth/providers";
import { getSessionUser } from "@/server/auth/session";
import { safeNextPath } from "@/utils/safe-path";
import { AuthFrame } from "./auth-frame";
import { SignInForm } from "./sign-in-form";

const ERRORS: Record<string, string> = {
  OAuthAccountNotLinked: "This email already has an account. Sign in the way you did the first time.",
  AccessDenied: "Access was denied. Check that your email address is verified with the provider.",
  Configuration: "This sign-in method is not working right now. Use another one or contact your administrator.",
};

export async function SignInPage({ mode, params }: { mode: "sign-in" | "sign-up"; params: { next?: string; email?: string; error?: string; reset?: string } }) {
  const next = safeNextPath(params.next) ?? undefined;
  if (await getSessionUser()) redirect(next ?? "/start");
  const configured = configuredProviders();
  const providers = OAUTH_PROVIDERS.map((id) => ({ id, configured: configured[id] })).filter((p) => p.configured || !env().AUTH_HIDE_UNCONFIGURED);
  const query = next ? `?next=${encodeURIComponent(next)}` : "";
  const signUp = mode === "sign-up";
  return (
    <AuthFrame
      title={signUp ? "Create your account" : `Sign in to ${brand.name}`}
      description={params.reset ? "Your password was changed. Sign in with the new one." : signUp ? "Free for up to three products. No card needed." : undefined}
      footer={
        <>
          {signUp ? "Already have an account? " : `New to ${brand.name}? `}
          <Link href={`${signUp ? "/login" : "/signup"}${query}`} className="font-medium text-accent underline-offset-2 hover:underline">
            {signUp ? "Sign in" : "Create an account"}
          </Link>
        </>
      }
    >
      <SignInForm
        mode={mode}
        providers={providers}
        next={next}
        email={params.email}
        initialError={params.error ? (ERRORS[params.error] ?? "Sign-in did not complete. Try again.") : undefined}
      />
    </AuthFrame>
  );
}
