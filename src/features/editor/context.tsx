"use client";

import { createContext, use, type RefObject } from "react";
import { useStore } from "zustand";
import type { ConfigurationSummary } from "@/server/services/configurations";
import type { LibraryModel, SavedMaterial } from "@/server/services/library";
import type { LengthUnit } from "../scene/units";
import type { ViewportApi } from "../scene/render/viewport";
import type { Autosave, SaveState } from "./autosave";
import type { EditorState, EditorStore } from "./store";

export interface EditorProject {
  id: string;
  name: string;
  published: boolean;
}

export interface EditorContextValue {
  store: EditorStore;
  viewport: RefObject<ViewportApi | null>;
  autosave: Autosave;
  save: { state: SaveState; message?: string };
  /** Saves pending edits. Resolves to whether the server has everything. */
  flush: () => Promise<boolean>;
  /** Saves and records a version. */
  saveVersion: () => Promise<void>;
  project: EditorProject;
  setProject: (patch: Partial<EditorProject>) => void;
  workspace: { id: string; name: string; slug: string };
  /** False for viewers, who can look around but not change anything. */
  editable: boolean;
  unit: LengthUnit;
  setUnit: (unit: LengthUnit) => void;
  configurations: ConfigurationSummary[];
  setConfigurations: (update: (current: ConfigurationSummary[]) => ConfigurationSummary[]) => void;
  models: LibraryModel[];
  setModels: (update: (current: LibraryModel[]) => LibraryModel[]) => void;
  materials: SavedMaterial[];
  setMaterials: (update: (current: SavedMaterial[]) => SavedMaterial[]) => void;
  assistantUsesModel: boolean;
  generation: { configured: boolean; name: string | null; test: boolean };
  dialog: EditorDialog;
  openDialog: (dialog: EditorDialog) => void;
}

export type EditorDialog =
  | null
  | { type: "share" }
  | { type: "shortcuts" }
  | { type: "preview" }
  | { type: "compare" }
  | { type: "import"; files: File[]; replaceId?: string }
  | { type: "generate" }
  | { type: "optimize"; objectId: string };

export const EditorContext = createContext<EditorContextValue | null>(null);

export function useEditorContext(): EditorContextValue {
  const value = use(EditorContext);
  if (!value) throw new Error("useEditorContext must be used inside the editor");
  return value;
}

export function useEditor<T>(selector: (state: EditorState) => T): T {
  return useStore(useEditorContext().store, selector);
}

/** Stable actions. Reading them does not subscribe to anything. */
export const useEditorActions = () => useEditorContext().store.getState();
