"use client";

import { Button } from "@/components/ui/button";
import { useWorkspace } from "../shell/app-shell";
import { TEMPLATE_CARDS } from "./template-cards";
import { Thumbnail } from "./thumbnail";

export function TemplateGallery({ preferred }: { preferred: string[] }) {
  const { can, createProject } = useWorkspace();
  // Products matching the answers from onboarding come first. The rest keep their order.
  const cards = [...TEMPLATE_CARDS].sort((a, b) => Number(preferred.includes(b.id)) - Number(preferred.includes(a.id)));
  return (
    <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((template) => (
        <article key={template.id} className="flex flex-col">
          <Thumbnail src={`/templates/${template.id}.webp`} className="aspect-4/3 rounded-lg" />
          <div className="mt-3 flex items-start justify-between gap-4">
            <div>
              <h2 className="heading text-base">{template.name}</h2>
              <p className="mt-0.5 text-ink-2">{template.description}</p>
            </div>
            {can("project:create") && (
              <Button size="sm" onClick={() => createProject(template.id)} aria-label={`Use ${template.name}`}>
                Use
              </Button>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
