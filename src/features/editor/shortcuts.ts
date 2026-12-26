"use client";

import { useEffect } from "react";
import { groupObjects, ungroup } from "../scene/document/grouping";
import { duplicateObjects, findObject, removeObjects, updatePart } from "../scene/document/operations";
import type { EditorContextValue } from "./context";

export const SHORTCUTS: { group: string; items: { keys: string; label: string }[] }[] = [
  {
    group: "Project",
    items: [
      { keys: "mod S", label: "Save a version" },
      { keys: "mod Z", label: "Undo" },
      { keys: "mod shift Z", label: "Redo" },
      { keys: "?", label: "Show this list" },
    ],
  },
  {
    group: "Tools",
    items: [
      { keys: "V", label: "Select" },
      { keys: "G", label: "Move" },
      { keys: "R", label: "Rotate" },
      { keys: "S", label: "Scale" },
      { keys: "M", label: "Measure" },
      { keys: "Esc", label: "Back to select, then clear selection" },
    ],
  },
  {
    group: "Objects",
    items: [
      { keys: "Delete", label: "Delete" },
      { keys: "mod D", label: "Duplicate" },
      { keys: "mod G", label: "Group" },
      { keys: "mod shift G", label: "Ungroup" },
      { keys: "H", label: "Hide or show" },
      { keys: "L", label: "Lock or unlock" },
    ],
  },
  {
    group: "View",
    items: [
      { keys: "F", label: "Frame the selection" },
      { keys: "D", label: "Show or hide dimensions" },
      { keys: "Shift click", label: "Add to the selection" },
    ],
  },
];

const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

export function useShortcuts({ store, viewport, editable, saveVersion, openDialog, dialog }: EditorContextValue): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      // Saving works everywhere, so the browser's own save dialog never opens.
      if (mod && key === "s") {
        event.preventDefault();
        if (editable && !event.repeat) void saveVersion();
        return;
      }
      if (dialog || event.altKey || isTyping(event.target) || window.document.querySelector("[role=menu],[role=dialog],[role=alertdialog]")) return;

      const state = store.getState();
      const { selection, document } = state;
      const run = (task: () => void) => {
        event.preventDefault();
        task();
      };

      if (mod) {
        if (!editable) return;
        if (key === "z") return run(event.shiftKey ? state.redo : state.undo);
        if (key === "y") return run(state.redo);
        if (!selection.objectIds.length) return;
        if (key === "d") {
          return run(() => {
            let copies: string[] = [];
            state.edit("Duplicate", (doc) => void (copies = duplicateObjects(doc, selection.objectIds, 300)));
            state.select(copies);
          });
        }
        if (key === "g") {
          return run(() => {
            let next: string[] = [];
            if (event.shiftKey) state.edit("Ungroup", (doc) => void (next = selection.objectIds.flatMap((id) => ungroup(doc, id))));
            else state.edit("Group", (doc) => void (next = [groupObjects(doc, selection.objectIds)].filter((id) => id !== null)));
            if (next.length) state.select(next);
          });
        }
        return;
      }

      switch (key) {
        case "v":
          return run(() => state.setTool("select"));
        case "m":
          return run(() => state.setTool("measure"));
        case "f":
          return run(() => viewport.current?.frame(selection.objectIds));
        case "d":
          return run(() => state.toggleView("dimensions"));
        case "?":
          return run(() => openDialog({ type: "shortcuts" }));
        case "escape":
          return run(() => {
            if (state.preview) state.setPreview(null);
            else if (state.tool !== "select") state.setTool("select");
            else state.select([]);
          });
      }
      if (!editable) return;
      switch (key) {
        case "g":
          return run(() => state.setTool("move"));
        case "r":
          return run(() => state.setTool("rotate"));
        case "s":
          return run(() => state.setTool("scale"));
      }
      if (!selection.objectIds.length) return;
      const { part } = selection;
      switch (key) {
        case "delete":
        case "backspace":
          return run(() => {
            // A component cannot be removed from its product, only hidden.
            if (part) {
              state.edit("Hide component", (doc) => updatePart(findObject(doc, part.objectId)!, part.key, { hidden: true }));
            } else state.edit("Delete", (doc) => removeObjects(doc, selection.objectIds));
          });
        case "h":
          return run(() => {
            if (part) {
              const hidden = findObject(document, part.objectId)?.parts[part.key]?.hidden;
              state.edit(hidden ? "Show component" : "Hide component", (doc) => updatePart(findObject(doc, part.objectId)!, part.key, { hidden: hidden ? undefined : true }));
              return;
            }
            const visible = selection.objectIds.some((id) => findObject(document, id)?.visible);
            state.edit(visible ? "Hide" : "Show", (doc) => selection.objectIds.forEach((id) => void (findObject(doc, id)!.visible = !visible)));
          });
        case "l":
          return run(() => {
            const locked = selection.objectIds.every((id) => findObject(document, id)?.locked);
            state.edit(locked ? "Unlock" : "Lock", (doc) => selection.objectIds.forEach((id) => void (findObject(doc, id)!.locked = !locked)));
          });
      }
    };
    // Capture, so that this runs before a dialog closes itself on Escape and still sees it open.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [store, viewport, editable, saveVersion, openDialog, dialog]);
}
