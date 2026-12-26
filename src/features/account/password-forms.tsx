"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import { onSubmit, useAction } from "@/hooks/use-action";
import { requestPasswordReset, resetPassword } from "./actions";

export function ForgotPasswordForm() {
  const { run, pending, error } = useAction(requestPasswordReset);
  const [sentTo, setSentTo] = useState<string | null>(null);
  if (sentTo) {
    return (
      <p role="status" className="text-base text-ink-2">
        If an account exists for <span className="font-medium text-ink">{sentTo}</span>, a link is on its way. It works for one hour.
      </p>
    );
  }
  const submit = async (form: FormData) => {
    const email = String(form.get("email") ?? "");
    if (await run({ email })) setSentTo(email);
  };
  return (
    <form onSubmit={onSubmit(submit)} className="grid gap-4" noValidate>
      <Field label="Email" error={error?.message}>
        {(control) => <Input {...control} name="email" type="email" autoComplete="email" autoFocus required />}
      </Field>
      <Button type="submit" size="lg" variant="primary" pending={pending} className="text-sm">
        Send reset link
      </Button>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const { run, pending, error } = useAction(resetPassword);
  const submit = async (form: FormData) => {
    if (await run({ token, password: String(form.get("password") ?? "") })) router.push("/login?reset=1");
  };
  return (
    <form onSubmit={onSubmit(submit)} className="grid gap-4" noValidate>
      <FormError>{error && !error.fields ? error.message : null}</FormError>
      <Field label="New password" hint="At least 10 characters." error={error?.fields?.password}>
        {(control) => <Input {...control} name="password" type="password" autoComplete="new-password" autoFocus required />}
      </Field>
      <Button type="submit" size="lg" variant="primary" pending={pending} className="text-sm">
        Save new password
      </Button>
    </form>
  );
}
