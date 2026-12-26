import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { AuthFrame } from "@/features/account/auth-frame";
import { ResetPasswordForm } from "@/features/account/password-forms";

export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (!token) {
    return (
      <AuthFrame title="This link is incomplete" description="Open the link from your email again, or ask for a new one.">
        <ButtonLink href="/forgot-password" variant="primary">
          Request a new link
        </ButtonLink>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame title="Choose a new password" description="You will be signed out on every device.">
      <ResetPasswordForm token={token} />
    </AuthFrame>
  );
}
