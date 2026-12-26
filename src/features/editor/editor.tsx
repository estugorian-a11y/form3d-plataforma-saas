"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, TooltipProvider } from "@/components/ui/overlay";
import { toast } from "@/components/ui/toast";
import { useMediaQuery } from "@/hooks/use-media-query";
import { call, runAction } from "@/hooks/use-action";
import type { Failure } from "@/lib/result";
import type { ConfigurationSummary } from "@/server/services/configurations";
import type { LibraryModel, SavedMaterial } from "@/server/services/library";
import { CompareDialog } from "../configurations/compare-dialog";
import { listModels } from "../library/actions";
import { GenerateDialog } from "../library/generate-dialog";
import { ImportDialog } from "../library/import-dialog";
import { OptimizeDialog } from "../library/optimize-dialog";
import { putThumbnail } from "../library/upload";
import { saveVersion as saveVersionAction } from "../projects/actions";
import { findObject, replaceSource } from "../scene/document/operations";
import type { SceneDocument } from "../scene/document/schema";
import type { ViewportApi } from "../scene/render/viewport";
import type { LengthUnit } from "../scene/units";
import { ShareDialog } from "../share/share-dialog";
import { createAutosave, type Draft, type SaveOutcome, type SaveState } from "./autosave";
import { AssistantPanel } from "./assistant-panel";
import { CompactEditor } from "./compact-editor";
import { EditorContext, useEditorContext, type EditorContextValue, type EditorDialog } from "./context";
import { Inspector } from "./inspector";
import { ObjectBrowser, objectFromModel, useAddToScene } from "./object-browser";
import { PreviewOverlay } from "./preview-overlay";
import { useShortcuts } from "./shortcuts";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { StatusBar } from "./status-bar";
import { createEditorStore } from "./store";
import { TopBar } from "./top-bar";
import { ViewportPanel } from "./viewport-panel";

export interface EditorProps {
  project: { id: string; name: string; published: boolean; revision: number; hasThumbnail: boolean };
  document: SceneDocument;
  workspace: { id: string; name: string; slug: string };
  editable: boolean;
  unit: LengthUnit;
  configurations: ConfigurationSummary[];
  models: LibraryModel[];
  materials: SavedMaterial[];
  assistantUsesModel: boolean;
  generation: { configured: boolean; name: string | null; test: boolean };
}

const draftKey = (projectId: string) => `draft:${projectId}`;

function readDraft(projectId: string): Draft | null {
  try {
    return JSON.parse(localStorage.getItem(draftKey(projectId)) ?? "null") as Draft | null;
  } catch {
    return null;
  }
}
function writeDraft(projectId: string, draft: Draft | null): void {
  try {
    if (draft) localStorage.setItem(draftKey(projectId), JSON.stringify(draft));
    else localStorage.removeItem(draftKey(projectId));
  } catch {
    // Storage can be full or disabled. The page still warns before it closes with unsaved work.
  }
}

async function sendDocument(projectId: string, baseRevision: number, document: SceneDocument): Promise<SaveOutcome> {
  let response: Response;
  try {
    response = await fetch(`/api/projects/${projectId}/document`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ baseRevision, document }),
    });
  } catch {
    return { ok: false, reason: "network", message: "Unable to reach the server." };
  }
  if (response.ok) return { ok: true, revision: ((await response.json()) as { revision: number }).revision };
  const body = (await response.json().catch(() => null)) as { error?: Failure } | null;
  if (response.status === 409) return { ok: false, reason: "conflict", message: body?.error?.message ?? "" };
  if (response.status >= 500 && !body) return { ok: false, reason: "network", message: "The server did not respond." };
  return { ok: false, reason: "rejected", message: body?.error?.message ?? "Your changes could not be saved." };
}

export function Editor(props: EditorProps) {
  const { editable, workspace } = props;
  const [project, setProjectState] = useState({ id: props.project.id, name: props.project.name, published: props.project.published });
  const [store] = useState(() => createEditorStore(props.document));
  const [save, setSave] = useState<{ state: SaveState; message?: string }>({ state: "saved" });
  const [configurations, setConfigurations] = useState(props.configurations);
  const [models, setModels] = useState(props.models);
  const [materials, setMaterials] = useState(props.materials);
  const [unit, setUnit] = useState(props.unit);
  const [dialog, openDialog] = useState<EditorDialog>(null);
  const [assistant, setAssistant] = useState(false);
  const [triangles, setTriangles] = useState(0);
  const [conflict, setConflict] = useState(false);
  const viewport = useRef<ViewportApi>(null);
  const thumbnail = useRef({ dirty: !props.project.hasThumbnail, busy: false });
  const wide = useMediaQuery("(min-width: 1024px)");

  const { id: projectId } = props.project;
  const [autosave] = useState(() =>
    createAutosave({
      document: props.document,
      revision: props.project.revision,
      online: navigator.onLine,
      save: (base, document) => sendDocument(projectId, base, document),
      writeDraft: (draft) => writeDraft(projectId, draft),
      onState: (state, message) => {
        setSave({ state, message });
        if (state === "conflict") setConflict(true);
      },
    }),
  );

  /** Renders a new project image in the background, at most once per pause. */
  const refreshThumbnail = useCallback(async () => {
    const status = thumbnail.current;
    if (!status.dirty || status.busy || !store.getState().document.objects.length || store.getState().preview) return;
    status.busy = true;
    status.dirty = false;
    const blob = await viewport.current?.capture({ width: 960, height: 720, fit: true });
    if (blob) await putThumbnail(`/api/projects/${projectId}/thumbnail`, blob);
    status.busy = false;
  }, [store, projectId]);

  useEffect(() => {
    if (!editable) return;
    const draft = readDraft(projectId);
    if (draft && JSON.stringify(draft.document) !== JSON.stringify(store.getState().document)) {
      store.getState().replaceDocument("Recover changes from this device", draft.document);
      autosave.recover(draft);
    } else if (draft) {
      writeDraft(projectId, null);
    }

    const unsubscribe = store.subscribe((state, previous) => {
      if (state.document === previous.document) return;
      thumbnail.current.dirty = true;
      autosave.change(state.document);
    });
    const online = () => autosave.setConnected(true);
    const offline = () => autosave.setConnected(false);
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (autosave.dirty) event.preventDefault();
    };
    const hidden = () => {
      if (window.document.visibilityState === "hidden" && autosave.dirty) void autosave.flush();
    };
    const timer = setInterval(() => void refreshThumbnail(), 12_000);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    window.addEventListener("beforeunload", beforeUnload);
    window.document.addEventListener("visibilitychange", hidden);
    return () => {
      unsubscribe();
      clearInterval(timer);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      window.removeEventListener("beforeunload", beforeUnload);
      window.document.removeEventListener("visibilitychange", hidden);
      autosave.dispose();
    };
  }, [store, autosave, editable, projectId, refreshThumbnail]);

  const flush = useCallback(() => autosave.flush(), [autosave]);
  const saveVersion = useCallback(async () => {
    if (!(await autosave.flush())) return void toast.error("Your changes are not saved yet, so a version cannot be created.");
    void refreshThumbnail();
    const result = await runAction(saveVersionAction({ projectId }));
    if (result) toast(result.data.created ? `Version ${result.data.number} saved` : `No changes since version ${result.data.number}`);
  }, [autosave, projectId, refreshThumbnail]);

  const context = useMemo<EditorContextValue>(
    () => ({
      store,
      viewport,
      autosave,
      save,
      flush,
      saveVersion,
      project,
      setProject: (patch) => setProjectState((current) => ({ ...current, ...patch })),
      workspace,
      editable,
      unit,
      setUnit,
      configurations,
      setConfigurations,
      models,
      setModels,
      materials,
      setMaterials,
      assistantUsesModel: props.assistantUsesModel,
      generation: props.generation,
      dialog,
      openDialog,
    }),
    [store, autosave, save, flush, saveVersion, project, workspace, editable, unit, configurations, models, materials, props.assistantUsesModel, props.generation, dialog],
  );

  return (
    <TooltipProvider>
      <EditorContext value={context}>
        <Shortcuts />
        {wide ? (
          <div className="flex h-dvh flex-col overflow-hidden">
            <TopBar assistantOpen={assistant} onToggleAssistant={() => setAssistant(!assistant)} />
            <div className="flex min-h-0 flex-1">
              <ObjectBrowser />
              <main className="relative flex min-w-0 flex-1">
                <ViewportPanel onTriangles={setTriangles} />
                {assistant && <AssistantPanel onClose={() => setAssistant(false)} />}
              </main>
              <Inspector />
            </div>
            <StatusBar triangles={triangles} />
          </div>
        ) : (
          <CompactEditor />
        )}
        <Dialogs />
        <ConflictDialog open={conflict} onClose={() => setConflict(false)} />
      </EditorContext>
    </TooltipProvider>
  );
}

function Shortcuts() {
  useShortcuts(useEditorContext());
  return null;
}

function Dialogs() {
  const context = useEditorContext();
  const { dialog, openDialog, store, project, setProject, workspace, unit, configurations, models, setModels, generation, flush } = context;
  const add = useAddToScene();
  const close = () => openDialog(null);
  const remember = (model: LibraryModel) => setModels((current) => [model, ...current.filter((item) => item.id !== model.id)]);
  const use = (model: LibraryModel, objectId: string, label: string) => {
    const { source } = objectFromModel(model);
    store.getState().edit(label, (doc) => {
      const target = findObject(doc, objectId);
      if (target) replaceSource(target, source);
    });
  };

  switch (dialog?.type) {
    case "share":
      return <ShareDialog project={project} published={project.published} beforeShare={flush} onPublished={() => setProject({ published: true })} onClose={close} />;
    case "shortcuts":
      return <ShortcutsDialog onClose={close} />;
    case "preview":
      return <PreviewOverlay onClose={close} />;
    case "compare":
      return <CompareDialog items={configurations} unit={unit} onClose={close} />;
    case "import":
      return (
        <ImportDialog
          files={dialog.files}
          workspaceId={workspace.id}
          unit={unit}
          onClose={close}
          onImported={(model) => {
            remember(model);
            if (dialog.replaceId) use(model, dialog.replaceId, "Replace model");
            else add(objectFromModel(model));
            close();
          }}
        />
      );
    case "generate":
      return (
        <GenerateDialog
          workspaceId={workspace.id}
          provider={generation}
          onClose={close}
          onGenerated={async (modelId) => {
            const result = await call(listModels({ workspaceId: workspace.id }));
            const model = result.ok ? result.data.find((item) => item.id === modelId) : undefined;
            if (model) {
              remember(model);
              add(objectFromModel(model));
            }
            close();
          }}
        />
      );
    case "optimize": {
      const source = findObject(store.getState().document, dialog.objectId)?.source;
      const model = source?.type === "model" ? models.find((item) => item.id === source.modelId) : undefined;
      if (source?.type !== "model" || !model) return null;
      return (
        <OptimizeDialog
          model={model}
          versionId={source.versionId}
          workspaceId={workspace.id}
          onClose={close}
          onOptimized={(next) => {
            remember(next);
            use(next, dialog.objectId, "Optimise model");
            toast("Now using the optimised version");
            close();
          }}
        />
      );
    }
    default:
      return null;
  }
}

/** Two people edited at once. Neither side is dropped without someone choosing. */
function ConflictDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { project, autosave, store } = useEditorContext();
  const [pending, setPending] = useState(false);

  const latest = async () => {
    const response = await fetch(`/api/projects/${project.id}/document`).catch(() => null);
    if (!response?.ok) return void toast.error("Unable to reach the server. Your changes are kept on this device.");
    return (await response.json()) as { revision: number; document: SceneDocument };
  };
  const resolve = async (keep: boolean) => {
    setPending(true);
    const server = await latest();
    if (server) {
      if (keep) await autosave.overwrite(server.revision);
      else {
        store.getState().replaceDocument("Load latest", server.document);
        autosave.adopt(server.document, server.revision);
      }
      onClose();
    }
    setPending(false);
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title="This project was changed somewhere else"
      description="Someone saved a newer design while you were working. Load it, or keep yours and replace theirs. Saved versions are not affected either way."
      confirmLabel="Load latest"
      onConfirm={async () => {
        await resolve(false);
        return false;
      }}
    >
      <Button className="w-full" pending={pending} onClick={() => void resolve(true)}>
        Keep my changes
      </Button>
    </ConfirmDialog>
  );
}
