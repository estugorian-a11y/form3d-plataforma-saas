import { normalizeSelection } from "../rules";
import { getTemplate } from "../templates";
import type { ModelSource, SceneDocument, SceneObject, Transform } from "./schema";

export const newId = () => crypto.randomUUID().replaceAll("-", "").slice(0, 16);

export const identity = (): Transform => ({ position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });

const shell = (name: string) => ({
  id: newId(),
  name,
  parentId: null,
  visible: true,
  locked: false,
  transform: identity(),
  parts: {},
});

export function createTemplateObject(templateId: string, name?: string): SceneObject {
  const template = getTemplate(templateId);
  return { ...shell(name ?? template.name), source: { type: "template", templateId, ...normalizeSelection(template, {}) } };
}

export const createModelObject = (name: string, source: Omit<ModelSource, "type">): SceneObject => ({
  ...shell(name),
  source: { type: "model", ...source },
});

export const createGroup = (name: string): SceneObject => ({ ...shell(name), source: { type: "group" } });

export const createDocument = (objects: SceneObject[] = []): SceneDocument => ({
  schemaVersion: 1,
  objects,
  lighting: {
    environment: "studio",
    environmentIntensity: 1,
    keyIntensity: 1.4,
    keyAngle: 35,
    fillIntensity: 0.5,
    background: "#e4e7e8",
    shadows: true,
    shadowQuality: "medium",
  },
  camera: null,
  rendering: { antialias: true, resolution: 1.5, ambientOcclusion: false, lod: true, maxTextureSize: 2048 },
});
