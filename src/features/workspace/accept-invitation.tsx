"use client";

import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { useAction } from "@/hooks/use-action";
import { acceptInvitation } from "./actions";

export function AcceptInvitation({ token }: { token: string }) {
  const { run, pending, error } = useAction(acceptInvitation);
  return (
    <div className="grid gap-4">
      <FormError>{error?.message}</FormError>
      <Button variant="primary" size="lg" className="text-sm" pending={pending} onClick={() => run({ token })}>
        Accept invitation
      </Button>
    </div>
  );
}
