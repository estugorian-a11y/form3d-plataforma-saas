"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/feedback";
import { runAction } from "@/hooks/use-action";
import { resendVerification } from "./actions";

export function VerifyEmailNotice({ email }: { email: string }) {
  const [sent, setSent] = useState(false);
  return (
    <Notice
      tone="accent"
      className="mb-8"
      action={
        <Button size="sm" disabled={sent} onClick={async () => setSent(Boolean(await runAction(resendVerification({}))))}>
          {sent ? "Sent" : "Send again"}
        </Button>
      }
    >
      Confirm {email} with the link we sent you.
    </Notice>
  );
}
