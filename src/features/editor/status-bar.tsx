"use client";

import { Keyboard, Minus, Plus } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { formatNumber, pluralize } from "@/utils/format";
import { getDimensions } from "../scene/document/dimensions";
import { findObject } from "../scene/document/operations";
import { formatLength, UNIT_LABELS, UNITS, type LengthUnit } from "../scene/units";
import { useEditor, useEditorContext } from "./context";

export function StatusBar({ triangles }: { triangles: number }) {
  const { unit, setUnit, openDialog, viewport } = useEditorContext();
  const count = useEditor((state) => state.document.objects.filter((object) => object.source.type !== "group").length);
  const selected = useEditor((state) => (state.selection.objectIds.length === 1 ? findObject(state.document, state.selection.objectIds[0]!) : undefined));
  const dimensions = selected ? getDimensions(selected) : [];
  return (
    <footer className="flex h-8 shrink-0 items-center gap-4 border-t border-line bg-surface pr-1.5 pl-3 text-xs text-ink-3">
      <span>{pluralize(count, "object")}</span>
      <span>{formatNumber(triangles)} triangles</span>
      {dimensions.length > 0 && (
        <span className="hidden truncate text-ink-2 xl:inline">
          {dimensions.map((d) => `${d.label} ${formatLength(d.mm, unit)}`).join("   ")}
        </span>
      )}
      <div className="ml-auto flex items-center gap-1">
        <IconButton label="Zoom out" size="icon-sm" onClick={() => viewport.current?.zoom(1.25)}>
          <Minus />
        </IconButton>
        <IconButton label="Zoom in" size="icon-sm" onClick={() => viewport.current?.zoom(0.8)}>
          <Plus />
        </IconButton>
        <Select aria-label="Units" value={unit} onChange={(event) => setUnit(event.target.value as LengthUnit)} className="w-32 [&_select]:h-6 [&_select]:border-transparent [&_select]:bg-transparent [&_select]:text-xs">
          {UNITS.map((value) => (
            <option key={value} value={value}>
              {UNIT_LABELS[value]}
            </option>
          ))}
        </Select>
        <button type="button" onClick={() => openDialog({ type: "shortcuts" })} className="flex h-6 items-center gap-1.5 rounded px-2 hover:bg-sunken hover:text-ink">
          <Keyboard className="size-3.5" />
          Keyboard shortcuts
        </button>
      </div>
    </footer>
  );
}
