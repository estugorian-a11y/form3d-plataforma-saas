import type { Metadata } from "next";
import Link from "next/link";
import { AuthFrame } from "@/features/account/auth-frame";
import { ForgotPasswordForm } from "@/features/account/password-forms";
import { env } from "@/lib/env";
import { mailConfigured } from "@/server/mail";
import { Notice } from "@/components/ui/feedback";

export const metadata: Metadata = { title: "Reset your password" };
export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <AuthFrame
      title="Reset your password"
      description="Enter your email and we will send you a link."
      footer={
        <Link href="/login" className="font-medium text-accent underline-offset-2 hover:underline">
          Back to sign in
        </Link>
      }
    >
      {!mailConfigured() && (
        <Notice tone="warning" className="mb-5">
          Email delivery is not configured. {env().NODE_ENV === "production" ? "Ask your administrator to reset your password." : "In development, messages are written to storage/outbox."}
        </Notice>
      )}
      <ForgotPasswordForm />
    </AuthFrame>
  );
}
