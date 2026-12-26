import type { SceneDocument } from "../scene/document/schema";

export type SaveState =
  | "saved"
  /** Changed since the last save; a save is scheduled. */
  | "unsaved"
  | "saving"
  /** No connection. Changes are kept on this device. */
  | "offline"
  /** Connected again, with changes that only exist on this device. */
  | "sync"
  /** Someone else saved in the meantime. */
  | "conflict"
  /** The server refused or failed. Retries on the next change or on request. */
  | "error";

export interface Draft {
  baseRevision: number;
  document: SceneDocument;
}

export type SaveOutcome = { ok: true; revision: number } | { ok: false; reason: "network" | "conflict" | "rejected"; message: string };

export interface AutosaveOptions {
  document: SceneDocument;
  revision: number;
  online: boolean;
  /** Milliseconds without edits before saving. */
  delay?: number;
  save: (baseRevision: number, document: SceneDocument) => Promise<SaveOutcome>;
  writeDraft: (draft: Draft | null) => void;
  onState: (state: SaveState, message?: string) => void;
}

/**
 * Keeps the server in step with the document on screen. One request at a time, always sending the latest state.
 * Has no dependency on the DOM, so every transition can be tested.
 */
export function createAutosave({ document, revision, online, delay = 1200, save, writeDraft, onState }: AutosaveOptions) {
  let latest = document;
  let stored = document;
  let base = revision;
  let connected = online;
  let blocked = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<boolean> | null = null;
  let state: SaveState = "saved";

  const report = (next: SaveState, message?: string) => {
    state = next;
    onState(next, message);
  };
  const dirty = () => latest !== stored;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), delay);
  };

  async function run(): Promise<boolean> {
    while (dirty()) {
      const sending = latest;
      report("saving");
      const outcome = await save(base, sending);
      if (!outcome.ok) {
        writeDraft({ baseRevision: base, document: latest });
        if (outcome.reason === "network") {
          report(connected ? "sync" : "offline");
        } else {
          blocked = outcome.reason === "conflict";
          report(outcome.reason === "conflict" ? "conflict" : "error", outcome.message);
        }
        return false;
      }
      base = outcome.revision;
      stored = sending;
    }
    writeDraft(null);
    report("saved");
    return true;
  }

  /** Saves now. Resolves to whether the server has everything. */
  function flush(): Promise<boolean> {
    clearTimeout(timer);
    if (blocked) return Promise.resolve(false);
    if (!connected) {
      if (dirty()) report("offline");
      return Promise.resolve(!dirty());
    }
    running ??= run().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    flush,
    change(next: SceneDocument) {
      if (next === latest) return;
      latest = next;
      // Undoing back to what the server has leaves nothing to save.
      if (!dirty() && !running) {
        clearTimeout(timer);
        writeDraft(null);
        if (!blocked) report("saved");
        return;
      }
      if (blocked) return writeDraft({ baseRevision: base, document: latest });
      if (!connected) {
        writeDraft({ baseRevision: base, document: latest });
        return report("offline");
      }
      if (!running) report("unsaved");
      schedule();
    },
    setConnected(next: boolean) {
      if (next === connected) return;
      connected = next;
      if (blocked || !dirty()) return;
      if (!next) {
        clearTimeout(timer);
        writeDraft({ baseRevision: base, document: latest });
        if (!running) report("offline");
      } else if (state === "offline") {
        report("sync");
      }
    },
    /** Adopts work left on this device by an earlier session. */
    recover(draft: Draft) {
      latest = draft.document;
      if (draft.baseRevision !== base) {
        blocked = true;
        report("conflict", "This project changed on the server while you were offline.");
      } else {
        report(connected ? "sync" : "offline");
      }
    },
    /** Continues from a state the server produced, such as a restored version. */
    adopt(next: SceneDocument, nextRevision: number) {
      clearTimeout(timer);
      latest = stored = next;
      base = nextRevision;
      blocked = false;
      writeDraft(null);
      report("saved");
    },
    /** Resolves a conflict by keeping what is on screen, on top of the given revision. */
    overwrite(currentRevision: number) {
      base = currentRevision;
      blocked = false;
      return flush();
    },
    get dirty() {
      return dirty();
    },
    get revision() {
      return base;
    },
    dispose: () => clearTimeout(timer),
  };
}

export type Autosave = ReturnType<typeof createAutosave>;
