"use client";

import { Box, ChevronRight, Component, Eye, EyeOff, Folder, Layers, Lock, Shapes, Sparkle, TriangleAlert, Unlock, Upload } from "lucide-react";
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button, buttonClass, IconButton } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { SearchInput } from "@/components/ui/field";
import { Tooltip } from "@/components/ui/overlay";
import { cn } from "@/utils/cn";
import { formatLength } from "../scene/units";
import { createModelObject, createTemplateObject } from "../scene/document/create";
import { moveInto } from "../scene/document/grouping";
import { addObject, childrenOf, findObject, templateParts, updatePart } from "../scene/document/operations";
import type { SceneObject } from "../scene/document/schema";
import { getDimensions } from "../scene/document/dimensions";
import { measure } from "../scene/render/bounds";
import { DEFAULT_VIEW } from "../scene/render/camera-rig";
import { PRIMITIVES, PRODUCT_TEMPLATES } from "../scene/templates";
import type { LibraryModel } from "@/server/services/library";
import { Thumbnail } from "../projects/thumbnail";
import { ACCEPT_MODELS } from "../library/accept";
import { useEditor, useEditorActions, useEditorContext } from "./context";

export function ObjectBrowser() {
  const [tab, setTab] = useState<"objects" | "library">("objects");
  const { editable } = useEditorContext();
  return (
    <aside aria-label="Objects and library" className="flex w-62 shrink-0 flex-col border-r border-line bg-surface">
      {editable && (
        <div className="p-2">
          <Segmented
            label="Panel"
            value={tab}
            onChange={setTab}
            options={[
              { value: "objects", label: "Objects" },
              { value: "library", label: "Library" },
            ]}
          />
        </div>
      )}
      {tab === "objects" ? <ObjectTree /> : <Library onAdded={() => setTab("objects")} />}
    </aside>
  );
}

// ───────────── Tree ─────────────

const DRAG_TYPE = "application/x-scene-object";

function ObjectTree() {
  const document = useEditor((state) => state.document);
  const nothingSelected = useEditor((state) => state.selection.objectIds.length === 0);
  const actions = useEditorActions();

  /** Arrow keys move between visible rows, as in any file tree. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const rows = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-row]")];
    const index = rows.indexOf(window.document.activeElement as HTMLElement);
    const next = rows[index + (event.key === "ArrowDown" ? 1 : -1)];
    if (index < 0 || !next) return;
    event.preventDefault();
    next.focus();
  };

  return (
    <div role="tree" aria-label="Scene" onKeyDown={onKeyDown} className="scroll-thin flex-1 overflow-y-auto px-1.5 pb-4">
      <Row
        depth={0}
        icon={<Layers />}
        name="Scene"
        selected={nothingSelected}
        onSelect={() => actions.select([])}
        onDropObject={(id) => actions.edit("Move out of group", (doc) => moveInto(doc, id, null))}
      />
      {childrenOf(document, null).map((object) => (
        <ObjectRow key={object.id} object={object} depth={0} />
      ))}
      {document.objects.length === 0 && <p className="px-2.5 pt-2 text-xs text-ink-3">Objects you add will be listed here.</p>}
    </div>
  );
}

function ObjectRow({ object, depth }: { object: SceneObject; depth: number }) {
  const { editable } = useEditorContext();
  const actions = useEditorActions();
  const document = useEditor((state) => state.document);
  const selected = useEditor((state) => state.selection.objectIds.includes(object.id) && !state.selection.part);
  const contains = useEditor((state) => state.selection.part?.objectId === object.id);
  const imported = useEditor((state) => state.importedParts[object.id]);
  const failed = useEditor((state) => state.modelErrors[object.id]);
  const [open, setOpen] = useState(object.source.type === "group");
  const expanded = open || contains;

  const parts = useMemo(() => {
    if (object.source.type === "template") {
      const list = templateParts(object);
      return list.length > 1 ? list.map(({ key, name }) => ({ key, name })) : [];
    }
    return object.source.type === "model" ? (imported ?? []) : [];
  }, [object, imported]);
  const children = object.source.type === "group" ? childrenOf(document, object.id) : [];
  const update = (label: string, recipe: (target: SceneObject) => void) =>
    actions.edit(label, (doc) => {
      const target = findObject(doc, object.id);
      if (target) recipe(target);
    });

  return (
    <>
      <Row
        depth={depth}
        icon={failed ? <TriangleAlert className="text-danger!" /> : object.source.type === "group" ? <Folder /> : object.source.type === "model" ? <Box /> : <Shapes />}
        name={object.name}
        muted={!object.visible}
        selected={selected}
        expandable={children.length > 0 || parts.length > 0}
        expanded={expanded}
        onToggle={() => setOpen(!expanded)}
        onSelect={(additive) => (additive ? actions.toggleSelected(object.id) : actions.select([object.id]))}
        onRename={editable ? (name) => update("Rename", (target) => void (target.name = name)) : undefined}
        dragId={editable ? object.id : undefined}
        onDropObject={object.source.type === "group" ? (id) => actions.edit("Move into group", (doc) => moveInto(doc, id, object.id)) : undefined}
        actions={
          editable && (
            <>
              <RowToggle on={object.locked} label={object.locked ? `Unlock ${object.name}` : `Lock ${object.name}`} onClick={() => update(object.locked ? "Unlock" : "Lock", (target) => void (target.locked = !target.locked))}>
                {object.locked ? <Lock /> : <Unlock />}
              </RowToggle>
              <RowToggle on={!object.visible} label={object.visible ? `Hide ${object.name}` : `Show ${object.name}`} onClick={() => update(object.visible ? "Hide" : "Show", (target) => void (target.visible = !target.visible))}>
                {object.visible ? <Eye /> : <EyeOff />}
              </RowToggle>
            </>
          )
        }
      />
      {expanded && children.map((child) => <ObjectRow key={child.id} object={child} depth={depth + 1} />)}
      {expanded && parts.map((part) => <PartRow key={part.key} object={object} partKey={part.key} name={part.name} depth={depth + 1} />)}
    </>
  );
}

function PartRow({ object, partKey, name, depth }: { object: SceneObject; partKey: string; name: string; depth: number }) {
  const { editable } = useEditorContext();
  const actions = useEditorActions();
  const selected = useEditor((state) => state.selection.part?.objectId === object.id && state.selection.part.key === partKey);
  const override = object.parts[partKey];
  const label = override?.name ?? name;
  const hidden = override?.hidden ?? false;
  const update = (action: string, patch: Parameters<typeof updatePart>[2]) =>
    actions.edit(action, (doc) => {
      const target = findObject(doc, object.id);
      if (target) updatePart(target, partKey, patch);
    });
  return (
    <Row
      depth={depth}
      icon={<Component />}
      name={label}
      muted={hidden || !object.visible}
      selected={selected}
      onSelect={() => actions.select([object.id], { objectId: object.id, key: partKey })}
      onRename={editable ? (next) => update("Rename component", { name: next === name ? undefined : next }) : undefined}
      actions={
        editable && (
          <RowToggle on={hidden} label={hidden ? `Show ${label}` : `Hide ${label}`} onClick={() => update(hidden ? "Show component" : "Hide component", { hidden: hidden ? undefined : true })}>
            {hidden ? <EyeOff /> : <Eye />}
          </RowToggle>
        )
      }
    />
  );
}

function RowToggle({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={cn("grid size-5.5 place-items-center rounded text-ink-3 hover:text-ink [&_svg]:size-3.5", on ? "text-ink-2" : "opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100")}
    >
      {children}
    </button>
  );
}

interface RowProps {
  depth: number;
  icon: ReactNode;
  name: string;
  selected: boolean;
  muted?: boolean;
  expandable?: boolean;
  expanded?: boolean;
  onToggle?: () => void;
  onSelect: (additive: boolean) => void;
  onRename?: (name: string) => void;
  dragId?: string;
  onDropObject?: (id: string) => void;
  actions?: ReactNode;
}

function Row({ depth, icon, name, selected, muted, expandable, expanded, onToggle, onSelect, onRename, dragId, onDropObject, actions }: RowProps) {
  const [renaming, setRenaming] = useState(false);
  const [over, setOver] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const finish = (value: string | null) => {
    setRenaming(false);
    const next = value?.trim().slice(0, 120);
    if (next && next !== name) onRename?.(next);
    row.current?.focus();
  };
  return (
    <div
      ref={row}
      data-row
      role="treeitem"
      aria-selected={selected}
      aria-expanded={expandable ? expanded : undefined}
      aria-level={depth + 1}
      tabIndex={0}
      draggable={Boolean(dragId) && !renaming}
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, dragId!);
        event.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(event) => {
        if (!onDropObject || !event.dataTransfer.types.includes(DRAG_TYPE)) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        setOver(false);
        const id = event.dataTransfer.getData(DRAG_TYPE);
        if (id) onDropObject?.(id);
      }}
      onClick={(event) => onSelect(event.shiftKey || event.metaKey || event.ctrlKey)}
      onDoubleClick={() => onRename && setRenaming(true)}
      onKeyDown={(event) => {
        if (renaming || event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(event.shiftKey);
        } else if (event.key === "F2" && onRename) setRenaming(true);
        else if ((event.key === "ArrowRight" && expandable && !expanded) || (event.key === "ArrowLeft" && expanded)) onToggle?.();
      }}
      style={{ paddingLeft: 6 + depth * 14 }}
      className={cn(
        "group/row flex h-7.5 cursor-default items-center gap-1.5 rounded-md pr-1 select-none",
        selected ? "bg-accent-soft text-accent-ink" : "hover:bg-sunken",
        over && "ring-1 ring-mark",
      )}
    >
      {expandable ? (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={(event) => {
            event.stopPropagation();
            onToggle?.();
          }}
          className="grid size-4 shrink-0 place-items-center text-ink-3"
        >
          <ChevronRight className={cn("size-3.5 transition-transform duration-100", expanded && "rotate-90")} />
        </button>
      ) : (
        <span className="w-4 shrink-0" />
      )}
      <span className="shrink-0 text-ink-3 [&_svg]:size-3.5">{icon}</span>
      {renaming ? (
        <input
          autoFocus
          aria-label="Name"
          defaultValue={name}
          maxLength={120}
          onFocus={(event) => event.currentTarget.select()}
          onClick={(event) => event.stopPropagation()}
          onBlur={(event) => finish(event.currentTarget.value)}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Enter") finish(event.currentTarget.value);
            if (event.key === "Escape") finish(null);
          }}
          className="h-6 w-full min-w-0 rounded border border-mark bg-surface px-1.5 text-ink outline-none"
        />
      ) : (
        <span className={cn("min-w-0 flex-1 truncate", muted && "text-ink-3 line-through decoration-line-strong")}>{name}</span>
      )}
      {!renaming && actions}
    </div>
  );
}

// ───────────── Library ─────────────

export function useAddToScene() {
  const { store, viewport } = useEditorContext();
  return (object: SceneObject) => {
    const first = store.getState().document.objects.length === 0;
    const scene = first ? null : viewport.current?.getScene();
    const occupied = scene ? measure(scene) : null;
    if (occupied && !occupied.isEmpty()) {
      // Placed beside what is already there instead of inside it.
      const width = getDimensions(object)[0]?.mm ?? 0;
      object.transform.position[0] = Math.ceil((occupied.max.x * 1000 + width / 2) / 10) * 10 + Math.max(20, Math.round(width * 0.02) * 10);
    }
    store.getState().edit(`Add ${object.name}`, (doc) => addObject(doc, object));
    store.getState().select([object.id]);
    // Give React and the renderer a moment to build it before moving the camera.
    setTimeout(() => viewport.current?.frame([], first ? { view: DEFAULT_VIEW } : undefined), 120);
  };
}

export const objectFromModel = (model: LibraryModel): SceneObject => {
  const latest = model.versions[0]!;
  return createModelObject(model.name, { modelId: model.id, versionId: latest.id, assetId: latest.assetId, size: latest.stats.size });
};

function Library({ onAdded }: { onAdded: () => void }) {
  const { models, openDialog, unit } = useEditorContext();
  const add = useAddToScene();
  const input = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const matches = (name: string) => !query || name.toLowerCase().includes(query);
  const insert = (object: SceneObject) => {
    add(object);
    onAdded();
  };
  const visibleModels = models.filter((model) => model.versions.length && matches(model.name));
  const products = PRODUCT_TEMPLATES.filter((template) => matches(template.name));
  const shapes = PRIMITIVES.filter((template) => matches(template.name));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid gap-2 px-2 pb-2">
        <SearchInput label="Search the library" value={search} onChange={(event) => setSearch(event.target.value)} />
        <div className="flex gap-1.5">
          <input
            ref={input}
            type="file"
            multiple
            accept={ACCEPT_MODELS}
            className="hidden"
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = "";
              if (files.length) openDialog({ type: "import", files });
            }}
          />
          <Button size="sm" className="h-8 flex-1" onClick={() => input.current?.click()}>
            <Upload />
            Upload
          </Button>
          <Tooltip label="Generate a model from text">
            <IconButton label="Generate a model from text" variant="secondary" onClick={() => openDialog({ type: "generate" })}>
              <Sparkle />
            </IconButton>
          </Tooltip>
        </div>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto px-2 pb-4">
        {visibleModels.length > 0 && (
          <LibraryGroup title="Your models">
            {visibleModels.map((model) => (
              <ModelCard
                key={model.id}
                name={model.name}
                detail={model.versions[0]!.stats.size.map((mm) => formatLength(mm, unit).replace(/ .*/, "")).join(" × ")}
                assetId={model.thumbnailAssetId}
                onAdd={() => insert(objectFromModel(model))}
              />
            ))}
          </LibraryGroup>
        )}
        {products.length > 0 && (
          <LibraryGroup title="Products">
            {products.map((template) => (
              <ModelCard key={template.id} name={template.name} src={`/templates/${template.id}.webp`} onAdd={() => insert(createTemplateObject(template.id))} />
            ))}
          </LibraryGroup>
        )}
        {shapes.length > 0 && (
          <div className="mt-4">
            <p className="px-1 pb-1.5 text-xs text-ink-3">Shapes</p>
            <div className="flex flex-wrap gap-1.5">
              {shapes.map((template) => (
                <button key={template.id} type="button" onClick={() => insert(createTemplateObject(template.id))} className={buttonClass({ size: "sm" })}>
                  {template.name}
                </button>
              ))}
            </div>
          </div>
        )}
        {!visibleModels.length && !products.length && !shapes.length && <p className="px-1 pt-3 text-ink-3">Nothing matches this search.</p>}
      </div>
    </div>
  );
}

const LibraryGroup = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-3 first:mt-1">
    <p className="px-1 pb-1.5 text-xs text-ink-3">{title}</p>
    <div className="grid grid-cols-2 gap-x-2 gap-y-2.5">{children}</div>
  </section>
);

const ModelCard = ({ name, detail, assetId, src, onAdd }: { name: string; detail?: string; assetId?: string | null; src?: string; onAdd: () => void }) => (
  <button type="button" onClick={onAdd} aria-label={`Add ${name}`} className="group min-w-0 rounded-md text-left">
    <Thumbnail assetId={assetId} src={src} className="aspect-4/3 rounded-md transition-[filter] group-hover:brightness-95" />
    <span className="mt-1 block truncate px-0.5 text-xs font-medium">{name}</span>
    {detail && <span className="block truncate px-0.5 text-2xs text-ink-3">{detail}</span>}
  </button>
);
