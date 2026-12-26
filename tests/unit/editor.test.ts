import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutosave, type Draft, type SaveOutcome, type SaveState } from "@/features/editor/autosave";
import { createEditorStore } from "@/features/editor/store";
import { createDocument, createTemplateObject } from "@/features/scene/document/create";
import { setDimension } from "@/features/scene/document/dimensions";
import { addObject, removeObjects, setParam } from "@/features/scene/document/operations";
import type { SceneDocument } from "@/features/scene/document/schema";

const scene = () => createDocument([createTemplateObject("sofa")]);

describe("history", () => {
  const setup = () => {
    let time = 0;
    const store = createEditorStore(scene(), () => time);
    const width = () => {
      const { source } = store.getState().document.objects[0]!;
      return source.type === "template" ? source.params.width : null;
    };
    const resize = (mm: number, key?: string) => store.getState().edit("Width", (doc) => setDimension(doc.objects[0]!, 0, mm, false), key);
    return { store, width, resize, wait: (ms: number) => (time += ms) };
  };

  it("undoes and redoes through several steps", () => {
    const { store, width, resize } = setup();
    resize(2000);
    resize(2200);
    store.getState().undo();
    expect(width()).toBe(2000);
    store.getState().undo();
    expect(width()).toBe(2280);
    store.getState().undo();
    store.getState().redo();
    store.getState().redo();
    expect(width()).toBe(2200);
    expect(store.getState().future).toEqual([]);
  });

  it("treats a slider drag as one step, and a later drag as another", () => {
    const { store, width, resize, wait } = setup();
    for (let mm = 2300; mm <= 2400; mm += 10) {
      resize(mm, "dimension:0");
      wait(16);
    }
    wait(2000);
    resize(3000, "dimension:0");
    expect(store.getState().past).toHaveLength(2);
    store.getState().undo();
    expect(width()).toBe(2400);
    store.getState().undo();
    expect(width()).toBe(2280);
  });

  it("forgets the redo branch after a new edit and ignores edits without effect", () => {
    const { store, resize } = setup();
    resize(2000);
    store.getState().undo();
    resize(2500);
    expect(store.getState().future).toEqual([]);
    resize(2500);
    expect(store.getState().past).toHaveLength(1);
  });

  it("keeps the selection valid", () => {
    const { store } = setup();
    const lamp = createTemplateObject("lamp");
    store.getState().edit("Add", (doc) => addObject(doc, lamp));
    store.getState().select([lamp.id], { objectId: lamp.id, key: "shade" });
    store.getState().undo();
    expect(store.getState().selection).toEqual({ objectIds: [], part: null });
    const id = store.getState().document.objects[0]!.id;
    store.getState().select([id]);
    store.getState().edit("Delete", (doc) => removeObjects(doc, [id]));
    expect(store.getState().selection.objectIds).toEqual([]);
  });

  it("never lets a preview reach the document", () => {
    const { store, width, resize } = setup();
    const other = scene();
    setParam(other.objects[0]!, "width", 3000);
    store.getState().setPreview({ document: other, label: "Proposal" });
    expect(width()).toBe(2280);
    resize(2000);
    expect(store.getState().preview).toBeNull();
    expect(width()).toBe(2000);
  });
});

describe("autosave", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  function setup(options: { online?: boolean; outcomes?: SaveOutcome[] } = {}) {
    const states: SaveState[] = [];
    const drafts: (Draft | null)[] = [];
    const sent: { base: number; document: SceneDocument }[] = [];
    const outcomes = [...(options.outcomes ?? [])];
    const initial = scene();
    let server = 5;
    const autosave = createAutosave({
      document: initial,
      revision: server,
      online: options.online ?? true,
      delay: 1000,
      save: async (base, document) => {
        sent.push({ base, document });
        await new Promise((resolve) => setTimeout(resolve, 50));
        return outcomes.shift() ?? { ok: true, revision: ++server };
      },
      writeDraft: (draft) => drafts.push(draft),
      onState: (state) => states.push(state),
    });
    return { autosave, states, drafts, sent, initial };
  }

  it("waits for a pause, then saves once with the latest state", async () => {
    const { autosave, states, sent } = setup();
    const [a, b] = [scene(), scene()];
    autosave.change(a);
    await vi.advanceTimersByTimeAsync(600);
    autosave.change(b);
    await vi.advanceTimersByTimeAsync(600);
    expect(sent).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(500);
    expect(sent).toEqual([{ base: 5, document: b }]);
    expect(states).toEqual(["unsaved", "unsaved", "saving", "saved"]);
    expect(autosave.revision).toBe(6);
  });

  it("sends edits made during a save in a second request, on the new revision", async () => {
    const { autosave, sent } = setup();
    autosave.change(scene());
    const saving = autosave.flush();
    const later = scene();
    autosave.change(later);
    await vi.runAllTimersAsync();
    expect(await saving).toBe(true);
    expect(sent.map((s) => s.base)).toEqual([5, 6]);
    expect(sent[1]!.document).toBe(later);
    expect(autosave.dirty).toBe(false);
  });

  it("keeps work on the device while offline and offers to sync afterwards", async () => {
    const { autosave, states, drafts, sent } = setup();
    autosave.setConnected(false);
    const doc = scene();
    autosave.change(doc);
    await vi.runAllTimersAsync();
    expect(sent).toHaveLength(0);
    expect(drafts.at(-1)).toEqual({ baseRevision: 5, document: doc });
    autosave.setConnected(true);
    expect(states.at(-1)).toBe("sync");
    const synced = autosave.flush();
    await vi.runAllTimersAsync();
    expect(await synced).toBe(true);
    expect(states.at(-1)).toBe("saved");
    expect(drafts.at(-1)).toBeNull();
  });

  it("treats a failed request as pending work, not as lost work", async () => {
    const { autosave, states, drafts } = setup({ outcomes: [{ ok: false, reason: "network", message: "" }] });
    autosave.change(scene());
    await vi.runAllTimersAsync();
    expect(states.at(-1)).toBe("sync");
    expect(drafts.at(-1)?.baseRevision).toBe(5);
    const retry = autosave.flush();
    await vi.runAllTimersAsync();
    expect(await retry).toBe(true);
  });

  it("stops on a conflict until the person decides", async () => {
    const { autosave, states, sent } = setup({ outcomes: [{ ok: false, reason: "conflict", message: "" }] });
    autosave.change(scene());
    await vi.runAllTimersAsync();
    expect(states.at(-1)).toBe("conflict");
    autosave.change(scene());
    await vi.runAllTimersAsync();
    expect(sent).toHaveLength(1);
    const kept = autosave.overwrite(9);
    await vi.runAllTimersAsync();
    expect(await kept).toBe(true);
    expect(sent.at(-1)!.base).toBe(9);
  });

  it("recovers a draft, and flags it when the server moved on", () => {
    const fresh = setup();
    fresh.autosave.recover({ baseRevision: 5, document: scene() });
    expect(fresh.states).toEqual(["sync"]);
    const stale = setup();
    stale.autosave.recover({ baseRevision: 3, document: scene() });
    expect(stale.states).toEqual(["conflict"]);
  });

  it("has nothing to save after undoing back to the saved state", async () => {
    const { autosave, sent, states, initial } = setup();
    autosave.change(scene());
    autosave.change(initial);
    await vi.runAllTimersAsync();
    expect(sent).toHaveLength(0);
    expect(states.at(-1)).toBe("saved");
  });
});
