"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { CopyButton } from "@/components/ui/copy";
import { Badge, EmptyState } from "@/components/ui/feedback";
import { Field, FormError, Input } from "@/components/ui/field";
import { ConfirmDialog, Modal } from "@/components/ui/overlay";
import { onSubmit, runAction, useAction } from "@/hooks/use-action";
import { formatDate, formatRelative } from "@/utils/format";
import { useWorkspace } from "../shell/app-shell";
import { createApiKey, revokeApiKey } from "../workspace/actions";

interface Key {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  lastUsedAt: Date | null;
  createdAt: Date;
}

export function ApiKeys({ keys, available }: { keys: Key[]; available: boolean }) {
  const { workspace } = useWorkspace();
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<Key | null>(null);
  return (
    <>
      {keys.length ? (
        <ul className="divide-y divide-line border-y border-line">
          {keys.map((key) => (
            <li key={key.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="flex items-center gap-2 font-medium">
                  <span className="truncate">{key.name}</span>
                  <Badge>{key.scopes.includes("write") ? "Read and write" : "Read"}</Badge>
                </p>
                <p className="text-xs text-ink-3">
                  <code>{key.prefix}…</code> created {formatDate(key.createdAt)}
                </p>
              </div>
              <span className="text-xs text-ink-3" suppressHydrationWarning>
                {key.lastUsedAt ? `Last used ${formatRelative(key.lastUsedAt)}` : "Never used"}
              </span>
              <Button size="sm" onClick={() => setRevoking(key)}>
                Revoke
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No API keys" className="rounded-lg border border-dashed border-line-strong py-8">
          Create one to read projects or save configurations from your own systems.
        </EmptyState>
      )}
      <Button variant="primary" className="mt-4" disabled={!available} onClick={() => setCreating(true)}>
        Create API key
      </Button>
      {creating && <CreateKeyDialog onClose={() => setCreating(false)} />}
      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(open) => !open && setRevoking(null)}
        title={`Revoke ${revoking?.name ?? ""}?`}
        description="Requests that use this key fail from now on. This cannot be undone."
        confirmLabel="Revoke key"
        destructive
        onConfirm={async () => Boolean(revoking && (await runAction(revokeApiKey({ workspaceId: workspace.id, id: revoking.id }), "Key revoked")))}
      />
    </>
  );
}

function CreateKeyDialog({ onClose }: { onClose: () => void }) {
  const { workspace } = useWorkspace();
  const { run, pending, error } = useAction(createApiKey);
  const [access, setAccess] = useState<"read" | "write">("read");
  const [key, setKey] = useState<string | null>(null);
  if (key) {
    return (
      <Modal open onOpenChange={(open) => !open && onClose()} title="Copy your key now" description="It is shown once. Store it where only your server can read it." footer={<Button onClick={onClose}>Done</Button>}>
        <div className="flex gap-2">
          <Input aria-label="API key" readOnly value={key} onFocus={(event) => event.currentTarget.select()} />
          <CopyButton text={key} variant="primary" className="h-9" />
        </div>
      </Modal>
    );
  }
  const submit = async (form: FormData) => {
    const result = await run({ workspaceId: workspace.id, name: String(form.get("name") ?? ""), access });
    if (result) setKey(result.data.key);
  };
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title="Create API key"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="create-key" variant="primary" pending={pending}>
            Create key
          </Button>
        </>
      }
    >
      <form id="create-key" onSubmit={onSubmit(submit)} className="grid gap-4">
        <FormError>{error && !error.fields ? error.message : null}</FormError>
        <Field label="Name" hint="Where it will be used." error={error?.fields?.name}>
          {(control) => <Input {...control} name="name" maxLength={80} autoFocus required placeholder="Online shop" />}
        </Field>
        <div className="grid gap-1.5">
          <span className="font-medium">Access</span>
          <Segmented
            label="Access"
            value={access}
            onChange={setAccess}
            options={[
              { value: "read", label: "Read" },
              { value: "write", label: "Read and write" },
            ]}
          />
        </div>
      </form>
    </Modal>
  );
}
