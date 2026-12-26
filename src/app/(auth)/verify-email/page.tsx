import type { Metadata } from "next";
import { AuthFrame } from "@/features/account/auth-frame";
import { VerifyEmailForm } from "@/features/account/verify-email-form";

export const metadata: Metadata = { title: "Confirm your email", referrer: "no-referrer" };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return (
    <AuthFrame title="Confirm your email" description="This lets us reach you about your account and your workspace.">
      <VerifyEmailForm token={(await searchParams).token ?? ""} />
    </AuthFrame>
  );
}
