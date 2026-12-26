import { produce } from "immer";
import { create } from "zustand";
import { createDocument, createTemplateObject } from "../scene/document/create";
import { describeChanges } from "../scene/document/describe";
import { setParam, setSlotMaterial } from "../scene/document/operations";
import type { SceneDocument, SceneObject } from "../scene/document/schema";
import { material } from "../scene/materials/library";

/** Products offered in the demo. Ids match the templates and their images. */
export const DEMO_PRODUCTS = [
  { id: "sofa", name: "Sofa" },
  { id: "speaker", name: "Speaker" },
  { id: "watch", name: "Watch" },
  { id: "shelving", name: "Shelving" },
  { id: "bottle", name: "Bottle" },
] as const;
export type DemoProduct = (typeof DEMO_PRODUCTS)[number]["id"];

function build(id: DemoProduct): SceneDocument {
  const object = createTemplateObject(id);
  if (id === "sofa") {
    setParam(object, "seats", 3);
    setSlotMaterial(object, "upholstery", material("fabric", "wool", "Moss"));
    setSlotMaterial(object, "accent", material("fabric", "boucle", "Chalk"));
    setSlotMaterial(object, "legs", material("wood", "oak", "Natural"));
  }
  return createDocument([object]);
}

interface DemoState {
  product: DemoProduct;
  initial: SceneDocument;
  document: SceneDocument;
  /** What this visitor picked, counted in this browser only. */
  picks: Record<string, number>;
  changes: number;
  choose: (product: DemoProduct) => void;
  edit: (recipe: (object: SceneObject) => void, material?: string) => void;
  reset: () => void;
}

const start = build("sofa");

/** One demo shared by several sections, so the page can show the visitor's own changes instead of invented ones. */
export const useDemo = create<DemoState>()((set) => ({
  product: "sofa",
  initial: start,
  document: start,
  picks: {},
  changes: 0,
  choose: (product) =>
    set(() => {
      const document = build(product);
      return { product, initial: document, document };
    }),
  edit: (recipe, label) =>
    set((state) => {
      const document = produce(state.document, (draft) => void recipe(draft.objects[0]!));
      if (document === state.document) return state;
      return { document, changes: state.changes + 1, picks: label ? { ...state.picks, [label]: (state.picks[label] ?? 0) + 1 } : state.picks };
    }),
  reset: () => set(({ initial }) => ({ document: initial })),
}));

export const demoChanges = (state: DemoState) => describeChanges(state.initial, state.document, "cm");
