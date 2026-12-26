"use client";

import { createContext, use } from "react";
import type { Object3D, Vector3 } from "three";
import type { MaterialSpec } from "../materials/spec";

export interface ModelPart {
  key: string;
  name: string;
}

export interface PartEvent {
  stopPropagation: () => void;
  shiftKey: boolean;
  /** Pixels the pointer travelled since it went down. */
  delta: number;
  point: Vector3;
}

export interface SceneContextValue {
  /** Turns an asset id into a URL the current viewer is allowed to read. */
  resolveAsset: (assetId: string) => string;
  maxTextureSize: number;
  lod: boolean;
  wireframe: boolean;
  /** Increase to try failed model files again. */
  attempt?: number;
  /** Called when an imported model has been read, with the components found in it. */
  onModelParts?: (objectId: string, parts: (ModelPart & { spec: MaterialSpec })[]) => void;
  onModelError?: (objectId: string, error: Error) => void;
  /** Set by the editor and viewer to receive selection. */
  onPartPointer?: (objectId: string, partKey: string, event: PartEvent) => void;
  registerObject?: (objectId: string, node: Object3D | null) => void;
  /** Called when geometry arrives outside of a document change, so bounds are measured again. */
  onGeometry?: () => void;
}

export const SceneContext = createContext<SceneContextValue>({
  resolveAsset: (id) => `/api/files/${id}`,
  maxTextureSize: 2048,
  lod: true,
  wireframe: false,
});

export const useSceneContext = () => use(SceneContext);
