"use client";

import { Columns3, Copy, Ellipsis, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/field";
import { ConfirmDialog, Menu, MenuItem, MenuSeparator } from "@/components/ui/overlay";
import { runAction } from "@/hooks/use-action";
import type { ConfigurationSummary } from "@/server/services/configurations";
import { cn } from "@/utils/cn";
import { formatRelative } from "@/utils/format";
import { putThumbnail } from "../library/upload";
import { createConfiguration, deleteConfiguration, duplicateConfiguration, updateConfiguration } from "../projects/actions";
import { Thumbnail } from "../projects/thumbnail";
import { describeMaterial } from "../scene/materials/library";
import type { SceneDocument } from "../scene/document/schema";
import { useEditor, useEditorActions, useEditorContext } from "../editor/context";

/** A name built from the most visible choices, such as "Walnut / Black / Large". */
export function suggestName(document: SceneDocument): string {
  const source = document.objects.find((o) => o.source.type === "template")?.source;
  if (source?.type !== "template") return "Variant";
  return Object.values(source.slots)
    .slice(0, 2)
    .map((spec) => describeMaterial(spec).split(", ").reverse().join(" "))
    .join(" / ")
    .slice(0, 80);
}

/** What a variant remembers: the scene, seen from where the person is looking now. */
export function useSnapshot() {
  const { store, viewport } = useEditorContext();
  return () => {
    const { document } = store.getState();
    return { ...document, camera: viewport.current?.read() ?? document.camera };
  };
}

export function useConfigurationActions() {
  const { project, configurations, setConfigurations, viewport } = useEditorContext();
  const snapshot = useSnapshot();
  const base = { projectId: project.id };

  const attachThumbnail = async (id: string) => {
    const blob = await viewport.current?.capture({ width: 640, height: 480, fit: true });
    const thumbnailAssetId = blob && (await putThumbnail(`/api/projects/${project.id}/thumbnail?configuration=${id}`, blob));
    if (thumbnailAssetId) setConfigurations((current) => current.map((item) => (item.id === id ? { ...item, thumbnailAssetId } : item)));
  };
  const merge = (next: ConfigurationSummary) => setConfigurations((current) => current.map((item) => (item.id === next.id ? { ...next, thumbnailAssetId: item.thumbnailAssetId } : item)));

  return {
    configurations,
    async create(name: string, state?: SceneDocument) {
      const result = await runAction(createConfiguration({ ...base, name, state: state ?? snapshot() }), "Variant saved");
      if (!result) return false;
      setConfigurations((current) => [...current, result.data]);
      if (!state) await attachThumbnail(result.data.id);
      return true;
    },
    async overwrite(id: string) {
      const result = await runAction(updateConfiguration({ ...base, id, state: snapshot() }), "Variant updated");
      if (!result) return;
      merge(result.data);
      await attachThumbnail(id);
    },
    async rename(id: string, name: string) {
      const result = await runAction(updateConfiguration({ ...base, id, name }));
      if (result) merge(result.data);
    },
    async duplicate(id: string) {
      const result = await runAction(duplicateConfiguration({ ...base, id }), "Variant duplicated");
      if (result) setConfigurations((current) => [...current, result.data]);
    },
    async remove(id: string) {
      const result = await runAction(deleteConfiguration({ ...base, id }), "Variant deleted");
      if (result) setConfigurations((current) => current.filter((item) => item.id !== id));
      return Boolean(result);
    },
  };
}

export function ConfigurationsPanel() {
  const { editable, openDialog } = useEditorContext();
  const { configurations, create, ...manage } = useConfigurationActions();
  const document = useEditor((state) => state.document);
  const [name, setName] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const save = async () => {
    if (pending || !name?.trim()) return;
    setPending(true);
    if (await create(name.trim())) setName(null);
    setPending(false);
  };

  return (
    <div className="p-3">
      {editable && document.objects.length > 0 && (
        <div className="mb-3 flex gap-2">
          {name === null ? (
            <Button variant="primary" className="flex-1" onClick={() => setName(suggestName(document))}>
              <Plus />
              Save as variant
            </Button>
          ) : (
            <form
              className="flex flex-1 gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <Input aria-label="Variant name" value={name} maxLength={120} autoFocus onFocus={(event) => event.currentTarget.select()} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => event.key === "Escape" && setName(null)} className="h-8.5" />
              <Button type="submit" variant="primary" pending={pending} disabled={!name.trim()}>
                Save
              </Button>
            </form>
          )}
          {configurations.length > 1 && name === null && (
            <Button onClick={() => openDialog({ type: "compare" })}>
              <Columns3 />
              Compare
            </Button>
          )}
        </div>
      )}
      {configurations.length === 0 ? (
        <EmptyState title="No variants yet" className="px-3 py-10">
          A variant keeps dimensions, materials, components and camera under one name, so customers can switch between them.
        </EmptyState>
      ) : (
        <ul className="grid gap-1.5">
          {configurations.map((configuration) => (
            <ConfigurationRow key={configuration.id} configuration={configuration} manage={manage} />
          ))}
        </ul>
      )}
    </div>
  );
}

const sameState = (a: SceneDocument, b: SceneDocument) => JSON.stringify({ ...a, camera: null }) === JSON.stringify({ ...b, camera: null });

function ConfigurationRow({ configuration, manage }: { configuration: ConfigurationSummary; manage: Omit<ReturnType<typeof useConfigurationActions>, "configurations" | "create"> }) {
  const { viewport, editable } = useEditorContext();
  const actions = useEditorActions();
  const document = useEditor((state) => state.document);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const active = sameState(document, configuration.state);

  const apply = () => {
    if (editable) {
      // The default view belongs to the project, so switching variants does not replace it.
      actions.replaceDocument(`Switch to ${configuration.name}`, { ...configuration.state, camera: document.camera });
    } else {
      actions.setPreview({ document: configuration.state, label: configuration.name });
    }
    if (configuration.state.camera) viewport.current?.apply(configuration.state.camera);
  };
  const finish = (value: string | null) => {
    setRenaming(false);
    const next = value?.trim();
    if (next && next !== configuration.name) void manage.rename(configuration.id, next);
  };

  return (
    <li className={cn("group flex items-center gap-3 rounded-lg border p-1.5 transition-colors", active ? "border-accent bg-accent-soft" : "border-transparent hover:bg-sunken")}>
      <button type="button" onClick={apply} aria-label={`Switch to ${configuration.name}`} aria-pressed={active} className="shrink-0 rounded-md">
        <Thumbnail assetId={configuration.thumbnailAssetId} className="h-12 w-16 rounded-md" />
      </button>
      <div className="min-w-0 flex-1">
        {renaming ? (
          <Input
            autoFocus
            aria-label="Variant name"
            defaultValue={configuration.name}
            maxLength={120}
            className="h-7.5"
            onFocus={(event) => event.currentTarget.select()}
            onBlur={(event) => finish(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") finish(event.currentTarget.value);
              if (event.key === "Escape") finish(null);
            }}
          />
        ) : (
          <button type="button" onClick={apply} className="block w-full text-left">
            <span className="block truncate font-medium">{configuration.name}</span>
            <span className="block truncate text-xs text-ink-3" suppressHydrationWarning>
              {active ? "Current" : formatRelative(configuration.updatedAt)}
              {configuration.versions > 1 && `, ${configuration.versions} revisions`}
            </span>
          </button>
        )}
      </div>
      {editable && (
        <Menu
          trigger={
            <IconButton label={`Actions for ${configuration.name}`} size="icon-sm">
              <Ellipsis />
            </IconButton>
          }
        >
          <MenuItem icon={<Save />} onSelect={() => void manage.overwrite(configuration.id)}>
            Update with current design
          </MenuItem>
          <MenuItem icon={<Pencil />} onSelect={() => setRenaming(true)}>
            Rename
          </MenuItem>
          <MenuItem icon={<Copy />} onSelect={() => void manage.duplicate(configuration.id)}>
            Duplicate
          </MenuItem>
          <MenuSeparator />
          <MenuItem icon={<Trash2 />} destructive onSelect={() => setDeleting(true)}>
            Delete
          </MenuItem>
        </Menu>
      )}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${configuration.name}?`}
        description="It also disappears from shared links and embeds."
        confirmLabel="Delete variant"
        destructive
        onConfirm={() => manage.remove(configuration.id)}
      />
    </li>
  );
}
