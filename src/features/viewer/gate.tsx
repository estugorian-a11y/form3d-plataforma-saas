"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useAction } from "@/hooks/use-action";
import { unlockShare } from "../share/actions";

export function PasswordGate({ token }: { token: string }) {
  const router = useRouter();
  const { run, pending, error } = useAction(unlockShare);
  const [password, setPassword] = useState("");
  const [opening, setOpening] = useState(false);
  return (
    <form
      className="mt-6 grid w-72 gap-4 text-left"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await run({ token, password })) {
          setOpening(true);
          router.refresh();
        }
      }}
    >
      <Field label="Password" error={error?.message}>
        {(control) => <Input {...control} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoFocus autoComplete="off" />}
      </Field>
      <Button type="submit" variant="primary" size="lg" className="text-sm" pending={pending || opening} disabled={!password}>
        Open
      </Button>
    </form>
  );
}
