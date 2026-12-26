"use client";

import { ArrowUp, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { CopyButton } from "@/components/ui/copy";
import { toast } from "@/components/ui/toast";
import { call, runAction } from "@/hooks/use-action";
import { cn } from "@/utils/cn";
import { applyOperations, type Proposal } from "../assistant/proposal";
import { useConfigurationActions } from "../configurations/panel";
import { askProjectAssistant, updateProject } from "../projects/actions";
import { describeChanges } from "../scene/document/describe";
import type { SceneDocument } from "../scene/document/schema";
import { useEditor, useEditorActions, useEditorContext } from "./context";

const STARTERS = ["Create a modern black version", "Suggest three variants", "Write a product description", "Optimise for phones", "What is roughness?"];

interface Answer {
  prompt: string;
  proposal: Proposal;
  /** The design the proposal was made for. It stays valid only while this is what is on screen. */
  basis: SceneDocument;
}

/** Suggests, never acts. Every change waits for Apply, and applying is a normal, undoable edit. */
export function AssistantPanel({ onClose }: { onClose: () => void }) {
  const { store, project, unit, assistantUsesModel } = useEditorContext();
  const actions = useEditorActions();
  const [prompt, setPrompt] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const dismiss = () => {
    actions.setPreview(null);
    setAnswer(null);
  };
  const ask = async (text: string) => {
    const request = text.trim();
    if (!request || pending) return;
    dismiss();
    setError(null);
    setPending(true);
    const { document, selection } = store.getState();
    const result = await call(askProjectAssistant({ projectId: project.id, prompt: request, document, objectId: selection.objectIds[0], unit }));
    setPending(false);
    if (!result.ok) return setError(result.error.message);
    setAnswer({ prompt: request, proposal: result.data.proposal, basis: document });
    setPrompt("");
  };

  return (
    <section aria-label="AI Assistant" className="absolute top-14 right-3 bottom-3 z-10 flex w-80 max-w-[calc(100%-1.5rem)] animate-pop-in flex-col rounded-xl border border-line bg-surface shadow-pop">
      <header className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-3">
        <div>
          <h2 className="heading text-sm">AI Assistant</h2>
          <p className="mt-0.5 text-xs text-ink-3">
            {assistantUsesModel ? "Proposes changes. Nothing happens until you apply them." : "No AI model is connected. Requests are matched to this product's options by built-in rules."}
          </p>
        </div>
        <IconButton label="Close assistant" size="icon-sm" className="-mr-1.5" onClick={() => (dismiss(), onClose())}>
          <X />
        </IconButton>
      </header>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pb-4" aria-live="polite">
        {pending ? (
          <p className="animate-shimmer text-ink-2">Working on a proposal…</p>
        ) : answer ? (
          <AnswerView answer={answer} onDismiss={dismiss} />
        ) : (
          <div className="grid gap-1.5">
            <FormError>{error}</FormError>
            {STARTERS.map((starter) => (
              <button key={starter} type="button" onClick={() => void ask(starter)} className="rounded-md border border-line px-3 py-2 text-left text-ink-2 transition-colors hover:border-line-strong hover:text-ink">
                {starter}
              </button>
            ))}
          </div>
        )}
      </div>
      <form
        className="flex items-end gap-2 border-t border-line p-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          void ask(prompt);
        }}
      >
        <textarea
          aria-label="Request"
          rows={2}
          maxLength={1000}
          value={prompt}
          placeholder="Oak legs and a darker fabric"
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void ask(prompt);
            }
          }}
          className="scroll-thin min-w-0 flex-1 resize-none bg-transparent px-1.5 py-1 outline-none placeholder:text-ink-3"
        />
        <IconButton type="submit" label="Send request" variant="primary" disabled={!prompt.trim()} pending={pending}>
          {!pending && <ArrowUp />}
        </IconButton>
      </form>
    </section>
  );
}

function AnswerView({ answer: { prompt, proposal, basis }, onDismiss }: { answer: Answer; onDismiss: () => void }) {
  const { project, unit, viewport } = useEditorContext();
  const actions = useEditorActions();
  const current = useEditor((state) => state.document);
  const previewing = useEditor((state) => state.preview?.label);
  const { create } = useConfigurationActions();
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const stale = current !== basis;

  const results = useMemo(
    () => proposal.variants.map((variant) => ({ name: variant.name, ...applyOperations(basis, variant.operations) })).map((result) => ({ ...result, changes: describeChanges(basis, result.document, unit) })),
    [proposal, basis, unit],
  );
  const chosen = results[index];
  const show = (i: number) => {
    setIndex(i);
    actions.setPreview({ document: results[i]!.document, label: results[i]!.name });
  };

  return (
    <div className="grid gap-4">
      <p className="text-xs text-ink-3">{prompt}</p>
      <p>{proposal.message}</p>

      {proposal.description && (
        <div className="grid gap-2.5">
          <p className="rounded-md bg-sunken p-3 leading-relaxed">{proposal.description}</p>
          <div className="flex gap-2">
            <Button variant="primary" size="sm" onClick={async () => (await runAction(updateProject({ projectId: project.id, description: proposal.description! }), "Description saved")) && onDismiss()}>
              Use as project description
            </Button>
            <CopyButton size="sm" text={proposal.description} />
          </div>
        </div>
      )}

      {results.length > 1 && (
        <div role="radiogroup" aria-label="Variants" className="grid gap-1">
          {results.map((result, i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={i === index}
              onClick={() => show(i)}
              className={cn("rounded-md border px-3 py-2 text-left font-medium transition-colors", i === index ? "border-accent bg-accent-soft text-accent-ink" : "border-line hover:border-line-strong")}
            >
              {result.name}
            </button>
          ))}
        </div>
      )}
      {chosen && (
        <>
          {chosen.changes.length ? (
            <ul className="grid gap-1 border-l-2 border-line pl-3 text-ink-2">
              {chosen.changes.map((change, i) => (
                <li key={i}>{change}</li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-3">This would not change the current design.</p>
          )}
          {chosen.skipped > 0 && <p className="text-xs text-warning">Some suggestions do not fit this product and were left out.</p>}
          {stale && <p className="text-xs text-warning">The design has changed since this proposal. Ask again to include your latest edits.</p>}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              disabled={!chosen.changes.length || stale}
              onClick={() => {
                actions.replaceDocument(chosen.name, chosen.document);
                toast("Applied", { action: { label: "Undo", onClick: actions.undo } });
                onDismiss();
              }}
            >
              Apply
            </Button>
            <Button size="sm" disabled={!chosen.changes.length} aria-pressed={previewing === chosen.name} onClick={() => (previewing === chosen.name ? actions.setPreview(null) : show(index))}>
              {previewing === chosen.name ? "Stop preview" : "Preview"}
            </Button>
            <Button size="sm" variant="ghost" onClick={onDismiss}>
              Cancel
            </Button>
          </div>
          {results.length > 1 && (
            <Button
              size="sm"
              variant="ghost"
              className="-ml-2 justify-self-start"
              pending={saving}
              onClick={async () => {
                setSaving(true);
                for (const result of results) await create(result.name, { ...result.document, camera: viewport.current?.read() ?? null });
                setSaving(false);
              }}
            >
              Save all as variants
            </Button>
          )}
        </>
      )}
      {!chosen && (
        <Button size="sm" variant="ghost" className="-ml-2 justify-self-start" onClick={onDismiss}>
          Ask something else
        </Button>
      )}
    </div>
  );
}
