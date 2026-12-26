"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/overlay";
import { onSubmit, useAction } from "@/hooks/use-action";
import { cn } from "@/utils/cn";
import { createProject } from "./actions";
import { TEMPLATE_CARDS } from "./template-cards";
import { Thumbnail } from "./thumbnail";

export function CreateProjectDialog({ workspaceId, initialTemplate, onClose }: { workspaceId: string; initialTemplate?: string; onClose: () => void }) {
  const router = useRouter();
  const { run, pending, error } = useAction(createProject);
  const [template, setTemplate] = useState<string | null>(initialTemplate ?? null);
  const [opening, setOpening] = useState(false);
  const chosen = TEMPLATE_CARDS.find((t) => t.id === template);

  const submit = async (form: FormData) => {
    const result = await run({ workspaceId, name: String(form.get("name") ?? ""), description: String(form.get("description") ?? ""), templateId: template });
    if (!result) return;
    setOpening(true);
    router.push(`/editor/${result.data.id}`);
  };

  return (
    <Modal
      open
      onOpenChange={(open) => !open && !pending && onClose()}
      title="New project"
      description="One project per product. You can add variants inside it."
      className="sm:w-[min(40rem,calc(100vw-2rem))]"
      footer={
        <>
          <Button onClick={onClose} disabled={pending || opening}>
            Cancel
          </Button>
          <Button type="submit" form="create-project" variant="primary" pending={pending || opening}>
            Create project
          </Button>
        </>
      }
    >
      <form id="create-project" onSubmit={onSubmit(submit)} className="grid gap-5">
        <FormError>{error && !error.fields?.name ? error.message : null}</FormError>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Field label="Name" error={error?.fields?.name}>
            {(control) => <Input {...control} name="name" autoFocus required maxLength={120} placeholder={chosen ? `Harbour ${chosen.name.toLowerCase()}` : "Harbour sofa"} />}
          </Field>
          <Field label="Description" hint="Optional.">
            {(control) => <Textarea {...control} name="description" rows={1} maxLength={1000} className="h-9 min-h-9" />}
          </Field>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Start from</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            <Choice selected={template === null} onSelect={() => setTemplate(null)} name="Empty scene" />
            {TEMPLATE_CARDS.map((item) => (
              <Choice key={item.id} selected={template === item.id} onSelect={() => setTemplate(item.id)} name={item.name} src={`/templates/${item.id}.webp`} />
            ))}
          </div>
          <p className="mt-3 text-xs text-ink-3">To use your own GLB, glTF, OBJ or FBX file, start from an empty scene and drop it into the editor.</p>
        </fieldset>
      </form>
    </Modal>
  );
}

const Choice = ({ selected, onSelect, name, src }: { selected: boolean; onSelect: () => void; name: string; src?: string }) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onSelect}
    className={cn("relative overflow-hidden rounded-md border text-left transition-colors", selected ? "border-accent ring-1 ring-accent" : "border-line hover:border-line-strong")}
  >
    <Thumbnail src={src} className="aspect-4/3" />
    <span className="block truncate px-2 py-1.5 text-xs font-medium">{name}</span>
    {selected && (
      <span className="absolute top-1.5 right-1.5 grid size-4.5 place-items-center rounded-full bg-accent text-on-accent">
        <Check className="size-3" strokeWidth={3} />
      </span>
    )}
  </button>
);
