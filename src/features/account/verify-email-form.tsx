"use client";

import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { useAction } from "@/hooks/use-action";
import { confirmEmail } from "./actions";

/** Confirming takes a click, because mail scanners open links on their own and would use up the token. */
export function VerifyEmailForm({ token }: { token: string }) {
  const { run, pending, error } = useAction(confirmEmail);
  const [done, setDone] = useState(false);
  if (done) {
    return (
      <div className="grid justify-items-start gap-4">
        <p role="status" className="text-base text-ink-2">
          Your address is confirmed.
        </p>
        <ButtonLink href="/start" variant="primary">
          Continue
        </ButtonLink>
      </div>
    );
  }
  return (
    <div className="grid justify-items-start gap-4">
      <FormError>{error?.message}</FormError>
      <Button variant="primary" size="lg" className="text-sm" pending={pending} onClick={async () => setDone(Boolean(await run({ token })))}>
        Confirm email
      </Button>
    </div>
  );
}
