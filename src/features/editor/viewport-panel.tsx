"use client";

import { Box, Grid3x3, Magnet, Maximize, Minimize, Move, MousePointer2, PenLine, Focus, Rotate3d, Ruler, Scale3d, SwitchCamera, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Button, buttonClass, IconButton } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/overlay";
import { supportHref } from "@/lib/brand";
import { cn } from "@/utils/cn";
import type { PartEvent, SceneContextValue } from "../scene/render/context";
import { Viewport } from "../scene/render/viewport";
import type { Vec3 } from "../scene/templates/types";
import { useEditor, useEditorActions, useEditorContext } from "./context";
import { DimensionLines, FloorGrid, Gizmo, Measurements, SelectionOutline, TriangleCount } from "./scene-tools";
import { pick } from "./selection";
import type { Tool } from "./store";

const TOOLS: { tool: Tool; label: string; shortcut: string; icon: ReactNode }[] = [
  { tool: "select", label: "Select", shortcut: "V", icon: <MousePointer2 /> },
  { tool: "move", label: "Move", shortcut: "G", icon: <Move /> },
  { tool: "rotate", label: "Rotate", shortcut: "R", icon: <Rotate3d /> },
  { tool: "scale", label: "Scale", shortcut: "S", icon: <Scale3d /> },
  { tool: "measure", label: "Measure", shortcut: "M", icon: <Ruler /> },
];

export function ViewportPanel({ onTriangles, compact = false }: { onTriangles?: (count: number) => void; compact?: boolean }) {
  const { store, viewport, unit, editable, openDialog } = useEditorContext();
  const actions = useEditorActions();
  const document = useEditor((state) => state.preview?.document ?? state.document);
  const previewLabel = useEditor((state) => state.preview?.label);
  const tool = useEditor((state) => state.tool);
  const view = useEditor((state) => state.view);
  const attempt = useEditor((state) => state.attempt);
  const failed = useEditor((state) => Object.keys(state.modelErrors).filter((id) => state.document.objects.some((o) => o.id === id)).length);
  const measuring = useEditor((state) => state.measurements.length > 0 || state.pendingPoint !== null);
  const empty = document.objects.length === 0;
  const frame = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [dropping, setDropping] = useState(false);

  useEffect(() => {
    const update = () => setFullscreen(window.document.fullscreenElement === frame.current);
    window.document.addEventListener("fullscreenchange", update);
    return () => window.document.removeEventListener("fullscreenchange", update);
  }, []);

  const onPartPointer = useCallback(
    (objectId: string, partKey: string, event: PartEvent) => {
      event.stopPropagation();
      // The end of an orbit is not a click.
      if (event.delta > 4) return;
      const state = store.getState();
      if (state.preview) return;
      if (state.tool === "measure") return state.addMeasurePoint(event.point.clone().multiplyScalar(1000).toArray() as Vec3);
      const { objectIds, part } = pick(state.document, state.selection, objectId, partKey, event.shiftKey);
      state.select(objectIds, part);
    },
    [store],
  );
  const context = useMemo<Partial<SceneContextValue>>(
    () => ({
      wireframe: view.wireframe,
      attempt,
      onPartPointer,
      onModelParts: (id, parts) => {
        const state = store.getState();
        state.setImportedParts(id, parts);
        state.setModelError(id, null);
      },
      onModelError: (id) => store.getState().setModelError(id, "Unable to load this model."),
    }),
    [view.wireframe, attempt, onPartPointer, store],
  );

  // Dropping files only means something with a file in hand, not when dragging text.
  const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");
  const drop = {
    onDragOver: (event: DragEvent) => {
      if (!editable || !hasFiles(event)) return;
      event.preventDefault();
      setDropping(true);
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
    },
    onDrop: (event: DragEvent) => {
      if (!editable || !hasFiles(event)) return;
      event.preventDefault();
      setDropping(false);
      openDialog({ type: "import", files: [...event.dataTransfer.files] });
    },
  };

  const missed = useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      ref={frame}
      className="relative h-full min-w-0 flex-1 overflow-hidden bg-[#e4e7e8]"
      {...drop}
      onPointerDown={(event) => (missed.current = { x: event.clientX, y: event.clientY })}
    >
      <Viewport
        ref={viewport}
        document={document}
        context={context}
        label="3D view. Drag to orbit, right-drag to pan, scroll to zoom."
        className={cn("absolute inset-0", tool === "measure" && "cursor-crosshair")}
        onPointerMissed={(event) => {
          const start = missed.current;
          if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4) return;
          if (store.getState().tool !== "measure") store.getState().select([]);
        }}
      >
        {view.grid && <FloorGrid />}
        {!previewLabel && !compact && (
          <>
            <SelectionOutline />
            {view.dimensions && <DimensionLines unit={unit} />}
            {editable && <Gizmo />}
          </>
        )}
        <Measurements unit={unit} />
        {onTriangles && <TriangleCount onChange={onTriangles} />}
      </Viewport>

      {!compact && (
        <div role="toolbar" aria-label="Tools" aria-orientation="vertical" className="absolute top-3 left-3 flex flex-col gap-0.5 rounded-lg border border-line bg-surface p-1 shadow-pop">
          {TOOLS.filter(({ tool: name }) => editable || name === "select" || name === "measure").map(({ tool: name, label, shortcut, icon }) => (
            <Tooltip key={name} label={label} shortcut={shortcut} side="right">
              <IconButton label={label} active={tool === name} onClick={() => actions.setTool(name)}>
                {icon}
              </IconButton>
            </Tooltip>
          ))}
        </div>
      )}

      <div role="toolbar" aria-label="View" className="absolute top-3 right-3 flex gap-0.5 rounded-lg border border-line bg-surface p-1 shadow-pop">
        {!compact && (
          <>
            <ViewToggle label="Grid" active={view.grid} onClick={() => actions.toggleView("grid")} icon={<Grid3x3 />} />
            <ViewToggle label="Dimensions" active={view.dimensions} onClick={() => actions.toggleView("dimensions")} icon={<PenLine />} />
            <ViewToggle label="Wireframe" active={view.wireframe} onClick={() => actions.toggleView("wireframe")} icon={<Box />} />
            {editable && <ViewToggle label="Snap to 1 cm and 15°" active={view.snap} onClick={() => actions.toggleView("snap")} icon={<Magnet />} />}
            <span aria-hidden className="mx-0.5 my-1 w-px bg-line" />
          </>
        )}
        <Tooltip label="Frame selection" shortcut="F">
          <IconButton label="Frame selection" onClick={() => viewport.current?.frame(store.getState().selection.objectIds)}>
            <Focus />
          </IconButton>
        </Tooltip>
        <Tooltip label="Reset camera">
          <IconButton
            label="Reset camera"
            onClick={() => {
              const saved = store.getState().document.camera;
              if (saved) viewport.current?.apply(saved);
              else viewport.current?.frame([], { view: [30, 14] });
            }}
          >
            <SwitchCamera />
          </IconButton>
        </Tooltip>
        {!compact && (
          <Tooltip label={fullscreen ? "Exit fullscreen" : "Fullscreen"}>
            <IconButton label={fullscreen ? "Exit fullscreen" : "Fullscreen"} onClick={() => void (fullscreen ? window.document.exitFullscreen() : frame.current?.requestFullscreen())}>
              {fullscreen ? <Minimize /> : <Maximize />}
            </IconButton>
          </Tooltip>
        )}
      </div>

      {previewLabel && (
        <div role="status" className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-ink py-1.5 pr-1.5 pl-3.5 text-sm text-surface shadow-pop">
          <span className="max-w-60 truncate">Previewing {previewLabel}</span>
          <button type="button" className="rounded px-2 py-1 font-semibold hover:bg-white/15" onClick={() => actions.setPreview(null)}>
            Exit preview
          </button>
        </div>
      )}
      {tool === "measure" && (
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-line bg-surface py-1.5 pr-1.5 pl-3.5 shadow-pop">
          <span className="text-ink-2">Click two points on the model.</span>
          {measuring && (
            <Button size="sm" variant="ghost" onClick={actions.clearMeasurements}>
              <X />
              Clear
            </Button>
          )}
        </div>
      )}
      {failed > 0 && (
        <div role="alert" className="absolute right-3 bottom-3 flex max-w-sm flex-wrap items-center gap-2 rounded-lg border border-line bg-surface py-2 pr-2 pl-3.5 shadow-pop">
          <span className="mr-2 font-medium">Unable to load {failed === 1 ? "this model" : `${failed} models`}.</span>
          <Button size="sm" variant="primary" onClick={actions.retryModels}>
            Retry
          </Button>
          <a href={supportHref("Unable to load a model")} target="_blank" rel="noreferrer" className={buttonClass({ size: "sm" })}>
            Contact support
          </a>
        </div>
      )}
      {empty && !previewLabel && <EmptyScene />}
      {dropping && (
        <div className="pointer-events-none absolute inset-2 grid place-items-center rounded-xl border-2 border-dashed border-mark bg-surface/85">
          <p className="heading text-lg">Drop to add to the scene</p>
        </div>
      )}
    </div>
  );
}

const ViewToggle = ({ label, active, onClick, icon }: { label: string; active: boolean; onClick: () => void; icon: ReactNode }) => (
  <Tooltip label={label}>
    <IconButton label={label} active={active} onClick={onClick}>
      {icon}
    </IconButton>
  </Tooltip>
);

function EmptyScene() {
  const { editable, openDialog } = useEditorContext();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
      <div className="pointer-events-auto max-w-sm text-center text-[#13191a]">
        <h2 className="heading text-lg">This scene is empty</h2>
        <p className="mt-1.5 text-[#485254]">{editable ? "Drop a GLB, glTF, OBJ or FBX file here, or pick a product from the library on the left." : "Nothing has been added to this project yet."}</p>
        {editable && (
          <>
            <input
              ref={input}
              type="file"
              multiple
              className="hidden"
              accept=".glb,.gltf,.obj,.fbx,.bin,.mtl,.png,.jpg,.jpeg,.webp"
              onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                event.target.value = "";
                if (files.length) openDialog({ type: "import", files });
              }}
            />
            <Button variant="primary" className="mt-5" onClick={() => input.current?.click()}>
              Upload a model
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

