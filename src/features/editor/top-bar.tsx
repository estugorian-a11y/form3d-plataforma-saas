"use client";

import { ArrowLeft, Cloud, CloudAlert, CloudOff, CloudUpload, Download, Eye, ImageDown, PanelRight, Redo2, Save, Share, Undo2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Mark } from "@/components/brand/logo";
import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog, Menu, MenuItem, MenuSeparator, Tooltip } from "@/components/ui/overlay";
import { toast } from "@/components/ui/toast";
import { runAction } from "@/hooks/use-action";
import { useModKey } from "@/hooks/use-mod-key";
import { cn } from "@/utils/cn";
import { publishProject, unpublishProject, updateProject } from "../projects/actions";
import type { SaveState } from "./autosave";
import { useEditor, useEditorActions, useEditorContext } from "./context";
import { downloadBlob, exportScene } from "./export";

const SAVE_LABELS: Record<SaveState, string> = {
  saved: "Saved",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  offline: "Offline changes detected",
  sync: "Changes not synced",
  conflict: "Changed elsewhere",
  error: "Not saved",
};

export function SaveStatus({ compact = false }: { compact?: boolean }) {
  const { save, flush, editable } = useEditorContext();
  if (!editable) return <span className="px-1.5 text-xs text-ink-3">View only</span>;
  const { state, message } = save;
  const Icon = state === "offline" ? CloudOff : state === "conflict" || state === "error" ? CloudAlert : state === "saved" ? Cloud : CloudUpload;
  const attention = state === "offline" || state === "conflict" || state === "error" || state === "sync";
  return (
    <span className="flex items-center gap-1.5" role="status" title={message}>
      <span className={cn("flex items-center gap-1.5 text-xs whitespace-nowrap", attention ? "text-warning" : "text-ink-3")}>
        <Icon className="size-3.5" aria-hidden />
        <span className={cn(compact && !attention && "sr-only")}>{SAVE_LABELS[state]}</span>
      </span>
      {(state === "sync" || state === "error") && (
        <Button size="sm" className="h-6 px-2" onClick={() => void flush()}>
          {state === "sync" ? "Sync changes" : "Retry"}
        </Button>
      )}
    </span>
  );
}

export function TopBar({ assistantOpen, onToggleAssistant }: { assistantOpen: boolean; onToggleAssistant: () => void }) {
  const { project, workspace, editable, saveVersion, openDialog, viewport } = useEditorContext();
  const actions = useEditorActions();
  const undoLabel = useEditor((state) => state.past.at(-1)?.label);
  const redoLabel = useEditor((state) => state.future[0]?.label);
  const empty = useEditor((state) => state.document.objects.length === 0);
  const mod = useModKey();
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const exportGlb = async () => {
    const scene = viewport.current?.getScene();
    if (!scene) return;
    setExporting(true);
    try {
      downloadBlob(await exportScene(scene), `${project.name}.glb`);
    } catch {
      toast.error("Unable to export this scene.");
    }
    setExporting(false);
  };
  const exportImage = async () => {
    const blob = await viewport.current?.capture({ width: 2400, height: 1800, type: "image/png" });
    if (blob) downloadBlob(blob, `${project.name}.png`);
    else toast.error("Unable to create the image.");
  };

  return (
    <header className="flex h-12 shrink-0 items-center gap-1 border-b border-line bg-surface px-2">
      <Tooltip label={`Back to ${workspace.name}`}>
        <Link href={`/w/${workspace.slug}/projects`} aria-label={`Back to ${workspace.name}`} className="group grid size-8 place-items-center rounded-md hover:bg-sunken">
          <Mark className="size-5 text-accent group-hover:hidden" />
          <ArrowLeft className="hidden size-4 group-hover:block" />
        </Link>
      </Tooltip>
      <ProjectName />
      <div className="mx-1 h-5 w-px bg-line" />
      {editable && (
        <>
          <Tooltip label={undoLabel ? `Undo ${undoLabel.toLowerCase()}` : "Undo"} shortcut={`${mod}Z`}>
            <IconButton label="Undo" disabled={!undoLabel} onClick={actions.undo}>
              <Undo2 />
            </IconButton>
          </Tooltip>
          <Tooltip label={redoLabel ? `Redo ${redoLabel.toLowerCase()}` : "Redo"} shortcut={`${mod}⇧Z`}>
            <IconButton label="Redo" disabled={!redoLabel} onClick={actions.redo}>
              <Redo2 />
            </IconButton>
          </Tooltip>
          <Tooltip label="Save a version" shortcut={`${mod}S`}>
            <IconButton
              label="Save a version"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                await saveVersion();
                setSaving(false);
              }}
            >
              <Save />
            </IconButton>
          </Tooltip>
        </>
      )}
      <div className="ml-1">
        <SaveStatus />
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        {editable && (
          <Button variant="ghost" aria-pressed={assistantOpen} onClick={onToggleAssistant} className={cn(assistantOpen && "bg-accent-soft text-accent-ink")}>
            <PanelRight />
            AI Assistant
          </Button>
        )}
        <Button variant="ghost" disabled={empty} onClick={() => openDialog({ type: "preview" })}>
          <Eye />
          Preview
        </Button>
        <Menu
          trigger={
            <Button variant="ghost" size="icon" className="px-0" aria-label="Export" disabled={empty} pending={exporting}>
              {!exporting && <Download />}
            </Button>
          }
        >
          <MenuItem icon={<Download />} onSelect={() => void exportGlb()}>
            Export as GLB
          </MenuItem>
          <MenuItem icon={<ImageDown />} onSelect={() => void exportImage()}>
            Export view as PNG
          </MenuItem>
        </Menu>
        {editable && (
          <>
            <Button onClick={() => openDialog({ type: "share" })}>
              <Share />
              Share
            </Button>
            <PublishButton disabled={empty} />
          </>
        )}
      </div>
    </header>
  );
}

function ProjectName() {
  const { project, setProject, editable } = useEditorContext();
  const [editing, setEditing] = useState(false);
  if (!editing) {
    return (
      <button type="button" disabled={!editable} title={editable ? "Rename project" : undefined} onClick={() => setEditing(true)} className="heading max-w-64 truncate rounded-md px-2 py-1 text-sm enabled:hover:bg-sunken disabled:cursor-default">
        {project.name}
      </button>
    );
  }
  const finish = async (value: string | null) => {
    setEditing(false);
    const name = value?.trim();
    if (!name || name === project.name) return;
    const previous = project.name;
    setProject({ name });
    if (!(await runAction(updateProject({ projectId: project.id, name })))) setProject({ name: previous });
  };
  return (
    <input
      autoFocus
      aria-label="Project name"
      defaultValue={project.name}
      maxLength={120}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={(event) => void finish(event.currentTarget.value)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") void finish(event.currentTarget.value);
        if (event.key === "Escape") void finish(null);
      }}
      className="heading h-7.5 w-56 rounded-md border border-mark bg-surface px-2 text-sm outline-none"
    />
  );
}

export function PublishButton({ disabled }: { disabled: boolean }) {
  const { project, setProject, flush, openDialog } = useEditorContext();
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const publish = async () => {
    setPending(true);
    if (await flush()) {
      const first = !project.published;
      const result = await runAction(publishProject({ projectId: project.id }));
      if (result) {
        setProject({ published: true });
        toast(`Version ${result.data.number} published`, { action: { label: "Get link", onClick: () => openDialog({ type: "share" }) } });
        if (first) openDialog({ type: "share" });
      }
    } else {
      toast.error("Your latest changes are not saved yet, so they cannot be published.");
    }
    setPending(false);
  };

  if (!project.published) {
    return (
      <Button variant="primary" pending={pending} disabled={disabled} onClick={publish}>
        Publish
      </Button>
    );
  }
  return (
    <>
      <Menu
        trigger={
          <Button variant="primary" pending={pending}>
            Publish
          </Button>
        }
      >
        <MenuItem onSelect={() => void publish()}>Publish current design</MenuItem>
        <MenuItem onSelect={() => openDialog({ type: "share" })}>Manage links</MenuItem>
        <MenuSeparator />
        <MenuItem destructive onSelect={() => setConfirming(true)}>
          Unpublish
        </MenuItem>
      </Menu>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Unpublish this project?"
        description="Public links and embeds show a notice until you publish again. Your work is not affected."
        confirmLabel="Unpublish"
        destructive
        onConfirm={async () => {
          if (!(await runAction(unpublishProject({ projectId: project.id }), "Unpublished"))) return false;
          setProject({ published: false });
        }}
      />
    </>
  );
}
