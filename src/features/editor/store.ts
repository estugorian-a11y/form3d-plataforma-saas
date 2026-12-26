import { produce } from "immer";
import { createStore } from "zustand/vanilla";
import type { SceneDocument } from "../scene/document/schema";
import { findObject } from "../scene/document/operations";
import type { MaterialSpec } from "../scene/materials/spec";
import type { Vec3 } from "../scene/templates/types";

export type Tool = "select" | "move" | "rotate" | "scale" | "measure";
export type Panel = "design" | "configurations" | "versions";

export interface PartSelection {
  objectId: string;
  key: string;
}

export interface Selection {
  objectIds: string[];
  /** A single component inside the only selected object. */
  part: PartSelection | null;
}

export interface ImportedPart {
  key: string;
  name: string;
  spec: MaterialSpec;
}

export interface Measurement {
  id: number;
  /** World space, millimetres. */
  from: Vec3;
  to: Vec3;
}

interface HistoryEntry {
  document: SceneDocument;
  label: string;
}

export interface EditorState {
  document: SceneDocument;
  past: HistoryEntry[];
  future: HistoryEntry[];
  selection: Selection;
  tool: Tool;
  panel: Panel;
  mode: "basic" | "advanced";
  view: { grid: boolean; wireframe: boolean; dimensions: boolean; snap: boolean };
  /** A document shown instead of the real one, for proposals, variants and old versions. Never saved. */
  preview: { document: SceneDocument; label: string } | null;
  measurements: Measurement[];
  pendingPoint: Vec3 | null;
  importedParts: Record<string, ImportedPart[]>;
  modelErrors: Record<string, string>;
  /** Counts retries of model files that failed to load. */
  attempt: number;

  /** Applies a change. Edits with the same key in quick succession become one undo step. */
  edit: (label: string, recipe: (document: SceneDocument) => void, mergeKey?: string) => void;
  replaceDocument: (label: string, document: SceneDocument) => void;
  undo: () => void;
  redo: () => void;
  select: (objectIds: string[], part?: PartSelection | null) => void;
  toggleSelected: (objectId: string) => void;
  setTool: (tool: Tool) => void;
  setPanel: (panel: Panel) => void;
  setMode: (mode: "basic" | "advanced") => void;
  toggleView: (key: keyof EditorState["view"]) => void;
  setPreview: (preview: EditorState["preview"]) => void;
  addMeasurePoint: (point: Vec3) => void;
  clearMeasurements: () => void;
  setImportedParts: (objectId: string, parts: ImportedPart[]) => void;
  setModelError: (objectId: string, message: string | null) => void;
  retryModels: () => void;
}

const HISTORY_LIMIT = 200;
const MERGE_WINDOW = 700;

/** Drops references to things that no longer exist, for example after undoing the creation of an object. */
function prune(selection: Selection, document: SceneDocument): Selection {
  const objectIds = selection.objectIds.filter((id) => findObject(document, id));
  const part = selection.part && objectIds.includes(selection.part.objectId) ? selection.part : null;
  return objectIds.length === selection.objectIds.length && part === selection.part ? selection : { objectIds, part };
}

export function createEditorStore(initial: SceneDocument, now: () => number = Date.now) {
  let merge: { key: string; at: number } | null = null;

  return createStore<EditorState>()((set, get) => ({
    document: initial,
    past: [],
    future: [],
    selection: { objectIds: [], part: null },
    tool: "select",
    panel: "design",
    mode: "basic",
    view: { grid: true, wireframe: false, dimensions: true, snap: false },
    preview: null,
    measurements: [],
    pendingPoint: null,
    importedParts: {},
    modelErrors: {},
    attempt: 0,

    edit(label, recipe, mergeKey) {
      const { document, past, selection } = get();
      const next = produce(document, (draft) => void recipe(draft));
      if (next === document) return;
      const at = now();
      const continues = mergeKey !== undefined && merge?.key === mergeKey && at - merge.at < MERGE_WINDOW && past.length > 0;
      merge = mergeKey === undefined ? null : { key: mergeKey, at };
      set({
        document: next,
        past: continues ? past : [...past, { document, label }].slice(-HISTORY_LIMIT),
        future: [],
        selection: prune(selection, next),
        // Editing while looking at a preview returns to the real document.
        preview: null,
      });
    },
    replaceDocument(label, document) {
      const current = get();
      merge = null;
      set({ document, past: [...current.past, { document: current.document, label }].slice(-HISTORY_LIMIT), future: [], selection: prune(current.selection, document), preview: null });
    },
    undo() {
      const { past, future, document, selection } = get();
      const previous = past.at(-1);
      if (!previous) return;
      merge = null;
      set({ document: previous.document, past: past.slice(0, -1), future: [{ document, label: previous.label }, ...future], selection: prune(selection, previous.document), preview: null });
    },
    redo() {
      const { past, future, document, selection } = get();
      const next = future[0];
      if (!next) return;
      merge = null;
      set({ document: next.document, future: future.slice(1), past: [...past, { document, label: next.label }], selection: prune(selection, next.document), preview: null });
    },
    select: (objectIds, part = null) => set({ selection: { objectIds, part } }),
    toggleSelected(objectId) {
      const { objectIds } = get().selection;
      set({ selection: { objectIds: objectIds.includes(objectId) ? objectIds.filter((id) => id !== objectId) : [...objectIds, objectId], part: null } });
    },
    setTool: (tool) => set({ tool, pendingPoint: null }),
    setPanel: (panel) => set({ panel }),
    setMode: (mode) => set({ mode }),
    toggleView: (key) => set(({ view }) => ({ view: { ...view, [key]: !view[key] } })),
    setPreview: (preview) => set({ preview }),
    addMeasurePoint(point) {
      const { pendingPoint, measurements } = get();
      if (!pendingPoint) set({ pendingPoint: point });
      else set({ pendingPoint: null, measurements: [...measurements, { id: (measurements.at(-1)?.id ?? 0) + 1, from: pendingPoint, to: point }] });
    },
    clearMeasurements: () => set({ measurements: [], pendingPoint: null }),
    setImportedParts: (objectId, parts) => set(({ importedParts }) => ({ importedParts: { ...importedParts, [objectId]: parts } })),
    setModelError: (objectId, message) =>
      set(({ modelErrors }) => {
        const next = { ...modelErrors };
        if (message) next[objectId] = message;
        else delete next[objectId];
        return { modelErrors: next };
      }),
    retryModels: () => set(({ attempt }) => ({ attempt: attempt + 1, modelErrors: {} })),
  }));
}

export type EditorStore = ReturnType<typeof createEditorStore>;
