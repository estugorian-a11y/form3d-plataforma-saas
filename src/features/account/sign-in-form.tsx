"use client";

import { ArrowLeft, Mail } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import { onSubmit, useAction } from "@/hooks/use-action";
import type { OAuthProviderId } from "@/server/auth/providers";
import { cn } from "@/utils/cn";
import { signInWithPassword, signInWithProvider, signUpWithPassword } from "./actions";
import { ProviderIcon } from "./provider-icons";

const LABELS: Record<OAuthProviderId, string> = { google: "Google", apple: "Apple", "microsoft-entra-id": "Microsoft" };

interface Props {
  mode: "sign-in" | "sign-up";
  providers: { id: OAuthProviderId; configured: boolean }[];
  next?: string;
  email?: string;
  initialError?: string;
}

export function SignInForm({ mode, providers, next, email: initialEmail = "", initialError }: Props) {
  const [step, setStep] = useState<"choose" | "email">(initialEmail ? "email" : "choose");
  const oauth = useAction(signInWithProvider);
  const signIn = useAction(signInWithPassword);
  const signUp = useAction(signUpWithPassword);
  const active = mode === "sign-up" ? signUp : signIn;

  if (step === "choose") {
    return (
      <div className="grid gap-2.5">
        <FormError>{oauth.error?.message ?? initialError}</FormError>
        {providers.map(({ id, configured }) => (
          <Button
            key={id}
            size="lg"
            disabled={!configured || oauth.pending}
            onClick={() => oauth.run({ provider: id, next })}
            className={cn("text-sm [&_svg]:size-4.5", !configured && "justify-between px-4")}
          >
            <span className="flex items-center gap-2.5">
              <ProviderIcon provider={id} />
              Continue with {LABELS[id]}
            </span>
            {!configured && <span className="text-xs font-normal">Not configured</span>}
          </Button>
        ))}
        <Button size="lg" variant="primary" onClick={() => setStep("email")} className="justify-center text-sm">
          <Mail />
          Continue with Email
        </Button>
      </div>
    );
  }

  const submit = (form: FormData) => {
    const value = (key: string) => String(form.get(key) ?? "");
    if (mode === "sign-up") void signUp.run({ name: value("name"), email: value("email"), password: value("password"), next });
    else void signIn.run({ email: value("email"), password: value("password"), next });
  };
  const fields = active.error?.fields ?? {};

  return (
    <form onSubmit={onSubmit(submit)} className="grid gap-4" noValidate>
      <FormError>{active.error && !Object.keys(fields).length ? active.error.message : null}</FormError>
      {mode === "sign-up" && (
        <Field label="Name" error={fields.name}>
          {(control) => <Input {...control} name="name" autoComplete="name" autoFocus required maxLength={80} />}
        </Field>
      )}
      <Field label="Work email" error={fields.email}>
        {(control) => <Input {...control} name="email" type="email" autoComplete="email" defaultValue={initialEmail} autoFocus={mode === "sign-in" && !initialEmail} required />}
      </Field>
      <Field
        label="Password"
        error={fields.password}
        hint={
          mode === "sign-up" ? (
            "At least 10 characters."
          ) : (
            <Link href="/forgot-password" className="underline-offset-2 hover:text-ink hover:underline">
              Forgot your password?
            </Link>
          )
        }
      >
        {(control) => (
          <Input {...control} name="password" type="password" autoComplete={mode === "sign-up" ? "new-password" : "current-password"} autoFocus={mode === "sign-in" && Boolean(initialEmail)} required />
        )}
      </Field>
      <Button type="submit" size="lg" variant="primary" pending={active.pending} className="mt-1 text-sm">
        {mode === "sign-up" ? "Create account" : "Sign in"}
      </Button>
      <Button variant="ghost" onClick={() => setStep("choose")} className="justify-self-center">
        <ArrowLeft />
        Other ways to continue
      </Button>
    </form>
  );
}
