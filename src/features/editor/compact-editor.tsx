"use client";

import { ArrowLeft, Ellipsis, Eye, Redo2, Share, Undo2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { EmptyState } from "@/components/ui/feedback";
import { Menu, MenuItem } from "@/components/ui/overlay";
import { ConfigurationsPanel } from "../configurations/panel";
import type { EditObject } from "../configurator/product-controls";
import { findObject, isLocked } from "../scene/document/operations";
import { ConfigurePanel, configurableObjects } from "../viewer/configure-panel";
import { useEditor, useEditorActions, useEditorContext } from "./context";
import { PublishButton, SaveStatus } from "./top-bar";
import { ViewportPanel } from "./viewport-panel";

/** For phones and small tablets: look, configure, save variants and share. Modelling tools stay on larger screens. */
export function CompactEditor() {
  const { project, workspace, editable, unit, openDialog, store } = useEditorContext();
  const actions = useEditorActions();
  const document = useEditor((state) => state.document);
  const canUndo = useEditor((state) => state.past.length > 0);
  const canRedo = useEditor((state) => state.future.length > 0);
  const [tab, setTab] = useState<"configure" | "variants">("configure");
  const empty = document.objects.length === 0;

  const edit = useMemo(
    () =>
      (objectId: string): EditObject =>
      (change, recipe) =>
        store.getState().edit(
          change.label,
          (doc) => {
            const target = findObject(doc, objectId);
            if (target && !isLocked(doc, objectId)) recipe(target);
          },
          `${objectId}:${change.key}`,
        ),
    [store],
  );

  return (
    <div className="flex h-dvh flex-col bg-surface">
      <header className="flex h-12 shrink-0 items-center gap-1 border-b border-line px-1.5">
        <Link href={`/w/${workspace.slug}/projects`} aria-label={`Back to ${workspace.name}`} className="grid size-9 place-items-center rounded-md">
          <ArrowLeft className="size-4" />
        </Link>
        <h1 className="heading min-w-0 flex-1 truncate text-sm">{project.name}</h1>
        <SaveStatus compact />
        {editable && (
          <>
            <IconButton label="Undo" disabled={!canUndo} onClick={actions.undo}>
              <Undo2 />
            </IconButton>
            <IconButton label="Redo" disabled={!canRedo} onClick={actions.redo}>
              <Redo2 />
            </IconButton>
            <PublishButton disabled={empty} />
          </>
        )}
        <Menu
          trigger={
            <IconButton label="More actions">
              <Ellipsis />
            </IconButton>
          }
        >
          <MenuItem icon={<Eye />} disabled={empty} onSelect={() => openDialog({ type: "preview" })}>
            Preview
          </MenuItem>
          {editable && (
            <MenuItem icon={<Share />} onSelect={() => openDialog({ type: "share" })}>
              Share
            </MenuItem>
          )}
        </Menu>
      </header>
      <div className="relative min-h-0 flex-1">
        <ViewportPanel compact />
      </div>
      <section aria-label="Configure" className="flex max-h-[48dvh] min-h-52 shrink-0 flex-col border-t border-line">
        <div className="p-2">
          <Segmented
            label="Panel"
            value={tab}
            onChange={setTab}
            options={[
              { value: "configure", label: "Configure" },
              { value: "variants", label: "Variants" },
            ]}
          />
        </div>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
          {tab === "variants" ? (
            <ConfigurationsPanel />
          ) : configurableObjects(document).length ? (
            <fieldset disabled={!editable} className="px-3 pb-5">
              <ConfigurePanel document={document} unit={unit} onEdit={edit} />
            </fieldset>
          ) : (
            <EmptyState title="Nothing to configure here" className="py-8">
              Open this project on a larger screen to add products and edit imported models.
            </EmptyState>
          )}
        </div>
      </section>
    </div>
  );
}
