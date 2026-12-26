"use client";

import { Focus, Maximize, Minimize, RotateCcw } from "lucide-react";
import dynamic from "next/dynamic";
import { produce } from "immer";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { IconButton } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { TooltipProvider } from "@/components/ui/overlay";
import { cn } from "@/utils/cn";
import type { EditObject } from "../configurator/product-controls";
import { describeDocument } from "../scene/document/describe";
import { findObject } from "../scene/document/operations";
import type { SceneDocument } from "../scene/document/schema";
import type { ViewportApi } from "../scene/render/viewport";
import type { LengthUnit } from "../scene/units";
import { ConfigurePanel, configurableObjects } from "./configure-panel";

const Viewport = dynamic(() => import("../scene/render/viewport").then((m) => m.Viewport), {
  ssr: false,
  loading: () => <Skeleton className="absolute inset-0 rounded-none" />,
});

export interface ViewerVariant {
  id: string;
  name: string;
  state: SceneDocument;
}

export type ViewerEvent =
  | { type: "MODEL_VIEW" }
  | { type: "VARIANT_SELECT" | "MATERIAL_SELECT" | "CONFIGURATION_CHANGE"; label: string };

export interface ViewerSummary {
  variant: string | null;
  choices: { label: string; value: string }[];
}

interface Props {
  name: string;
  document: SceneDocument;
  variants: ViewerVariant[];
  unit: LengthUnit;
  allowMaterials?: boolean;
  allowOptions?: boolean;
  resolveAsset?: (assetId: string) => string;
  onEvent?: (event: ViewerEvent) => void;
  onChange?: (summary: ViewerSummary) => void;
  /** Leaves out the title, which the surrounding page already shows. */
  bare?: boolean;
  actions?: ReactNode;
}

/** What a customer sees: the product, its variants, and the choices the owner opened up. Changes stay in their browser. */
export function ProductViewer({ name, document: initial, variants, unit, allowMaterials = true, allowOptions = true, resolveAsset, onEvent, onChange, bare = false, actions }: Props) {
  const [document, setDocument] = useState(initial);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const viewport = useRef<ViewportApi>(null);
  const frame = useRef<HTMLDivElement>(null);
  const events = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const latest = useRef({ onEvent, onChange });
  useEffect(() => {
    latest.current = { onEvent, onChange };
  });

  useEffect(() => {
    const pending = events.current;
    const update = () => setFullscreen(window.document.fullscreenElement === frame.current);
    window.document.addEventListener("fullscreenchange", update);
    return () => {
      window.document.removeEventListener("fullscreenchange", update);
      pending.forEach(clearTimeout);
    };
  }, []);

  const context = useMemo(() => (resolveAsset ? { resolveAsset } : undefined), [resolveAsset]);
  /** Waits until someone settles on a value, so dragging through colours counts once. */
  const report = useCallback((key: string, event: ViewerEvent) => {
    clearTimeout(events.current.get(key));
    events.current.set(
      key,
      setTimeout(() => latest.current.onEvent?.(event), 900),
    );
  }, []);
  const announce = useCallback(
    (next: SceneDocument, variant: string | null) =>
      latest.current.onChange?.({
        variant,
        choices: describeDocument(next, unit)
          .filter((attribute) => attribute.group !== "Scene" && attribute.group !== "Placement")
          .map(({ label, value }) => ({ label, value })),
      }),
    [unit],
  );

  const onReady = useCallback(() => {
    setReady(true);
    latest.current.onEvent?.({ type: "MODEL_VIEW" });
  }, []);
  const choose = (variant: ViewerVariant) => {
    setVariantId(variant.id);
    setDocument(variant.state);
    if (variant.state.camera) viewport.current?.apply(variant.state.camera);
    report("variant", { type: "VARIANT_SELECT", label: variant.name });
    announce(variant.state, variant.name);
  };
  const edit = (objectId: string): EditObject => (change, recipe) => {
    const next = produce(document, (draft) => {
      const target = findObject(draft, objectId);
      if (target) recipe(target);
    });
    if (next === document) return;
    setDocument(next);
    setVariantId(null);
    report(change.key, { type: change.kind === "material" ? "MATERIAL_SELECT" : "CONFIGURATION_CHANGE", label: (change.detail ?? change.label).slice(0, 120) });
    announce(next, null);
  };
  const reset = () => {
    setDocument(initial);
    setVariantId(null);
    if (initial.camera) viewport.current?.apply(initial.camera);
    else viewport.current?.frame([], { view: [30, 14] });
    announce(initial, null);
  };

  const configurable = (allowMaterials || allowOptions) && configurableObjects(document).length > 0;
  const panel = configurable || variants.length > 0;
  return (
    <TooltipProvider>
      <div ref={frame} className="flex h-full flex-col bg-surface lg:flex-row">
        <div className="relative min-h-0 flex-1" style={{ background: document.lighting.background }}>
          <Viewport ref={viewport} document={document} context={context} label={`${name} in 3D. Drag to rotate, scroll or pinch to zoom.`} className="absolute inset-0" onReady={onReady} maxDpr={2} />
          {!ready && <p className="pointer-events-none absolute inset-x-0 bottom-6 text-center text-xs text-[#667073]">Loading {name}…</p>}
          {!bare && <h1 className="heading pointer-events-none absolute top-5 left-5 max-w-[60%] text-lg text-[#13191a] sm:top-6 sm:left-7 sm:text-xl">{name}</h1>}
          <div role="toolbar" aria-label="View" className="absolute top-3 right-3 flex gap-0.5 rounded-lg border border-line bg-surface p-1 shadow-pop">
            {actions}
            <IconButton label="Fit to view" onClick={() => viewport.current?.frame([], { view: [30, 14] })}>
              <Focus />
            </IconButton>
            {document !== initial && (
              <IconButton label="Start over" onClick={reset}>
                <RotateCcw />
              </IconButton>
            )}
            <IconButton label={fullscreen ? "Exit fullscreen" : "Fullscreen"} onClick={() => void (fullscreen ? window.document.exitFullscreen() : frame.current?.requestFullscreen?.())}>
              {fullscreen ? <Minimize /> : <Maximize />}
            </IconButton>
          </div>
        </div>
        {panel && (
          <aside aria-label="Configure" className="scroll-thin max-h-[46%] shrink-0 overflow-y-auto border-line p-4 max-lg:border-t lg:max-h-none lg:w-84 lg:border-l lg:p-5">
            {variants.length > 0 && (
              <div className={cn(configurable && "mb-6")}>
                <h2 className="mb-2.5 font-semibold">Variants</h2>
                <div className="scroll-thin flex gap-1.5 max-lg:-mx-4 max-lg:overflow-x-auto max-lg:px-4 max-lg:pb-1 lg:flex-col">
                  {variants.map((variant) => (
                    <button
                      key={variant.id}
                      type="button"
                      aria-pressed={variant.id === variantId}
                      onClick={() => choose(variant)}
                      className={cn("rounded-md border px-3 py-2 text-left font-medium whitespace-nowrap transition-colors lg:truncate", variant.id === variantId ? "border-accent bg-accent-soft text-accent-ink" : "border-line hover:border-line-strong")}
                    >
                      {variant.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {configurable && <ConfigurePanel document={document} unit={unit} onEdit={edit} allowMaterials={allowMaterials} allowOptions={allowOptions} />}
          </aside>
        )}
      </div>
    </TooltipProvider>
  );
}
