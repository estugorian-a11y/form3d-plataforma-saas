"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { Field, FormError, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/overlay";
import { call } from "@/hooks/use-action";
import { pollGeneration, startGeneration } from "./actions";

export function GenerateDialog({ workspaceId, provider, onClose, onGenerated }: { workspaceId: string; provider: { configured: boolean; name: string | null; test: boolean }; onClose: () => void; onGenerated: (modelId: string) => Promise<void> }) {
  const [prompt, setPrompt] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const generate = async () => {
    setError(null);
    setPending(true);
    const fail = (message: string) => {
      setError(message);
      setPending(false);
    };
    const started = await call(startGeneration({ workspaceId, prompt }));
    if (!started.ok) return fail(started.error.message);
    // Up to ten minutes. The job continues on the server if this dialog closes.
    for (let attempt = 0; attempt < 200 && open.current; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      const update = await call(pollGeneration({ workspaceId, jobId: started.data.jobId }));
      if (!update.ok) return fail(update.error.message);
      if (update.data.status === "FAILED") return fail(update.data.error ?? "The service could not create this model.");
      if (update.data.status === "SUCCEEDED" && update.data.modelId) return onGenerated(update.data.modelId);
    }
    if (open.current) fail("This is taking longer than expected. The model will appear in your library when it is ready.");
  };

  if (!provider.configured) {
    return (
      <Modal open onOpenChange={(next) => !next && onClose()} title="Generate a model">
        <EmptyState title="No generation service is connected" className="px-2 py-8" action={<Button onClick={onClose}>Close</Button>}>
          Creating models from text needs an external 3D service, which has not been set up on this deployment. You can upload a model or start from a template instead.
        </EmptyState>
      </Modal>
    );
  }
  return (
    <Modal
      open
      onOpenChange={(next) => !next && onClose()}
      title="Generate a model"
      description={`Uses ${provider.name}. The result is added to your library.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" pending={pending} disabled={prompt.trim().length < 3} onClick={generate}>
            {pending ? "Generating…" : "Generate"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <FormError>{error}</FormError>
        {provider.test && <Notice tone="warning">This is a test provider. It returns a product from the library to exercise the process, not a generated model.</Notice>}
        <Field label="Describe the product">
          {(control) => <Textarea {...control} value={prompt} maxLength={600} rows={3} autoFocus disabled={pending} onChange={(event) => setPrompt(event.target.value)} placeholder="Low oak side table with rounded edges and a lower shelf" />}
        </Field>
      </div>
    </Modal>
  );
}
