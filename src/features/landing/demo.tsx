"use client";

import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useRef } from "react";
import { IconButton } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/overlay";
import { cn } from "@/utils/cn";
import { Thumbnail } from "../projects/thumbnail";
import type { EditObject } from "../configurator/product-controls";
import type { ViewportApi } from "../scene/render/viewport";
import { ConfigurePanel } from "../viewer/configure-panel";
import { LazyStage } from "./lazy-stage";
import { DEMO_PRODUCTS, useDemo } from "./store";

/** The real configurator, running on the real scene engine. */
export function Demo() {
  const { product, document, choose, edit, reset, initial } = useDemo();
  const viewport = useRef<ViewportApi>(null);
  const onEdit = useCallback(
    (): EditObject => (change, recipe) => edit(recipe, change.kind === "material" ? change.detail : undefined),
    [edit],
  );
  return (
    <TooltipProvider>
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <div role="group" aria-label="Product" className="scroll-thin flex gap-1 overflow-x-auto border-b border-line p-2">
          {DEMO_PRODUCTS.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === product}
              onClick={() => {
                choose(id);
                // Products range from a watch to a sofa, so the camera has to follow.
                setTimeout(() => viewport.current?.frame([], { view: [28, 13] }), 140);
              }}
              className={cn("flex shrink-0 items-center gap-2.5 rounded-lg py-1 pr-3.5 pl-1 font-medium transition-colors", id === product ? "bg-accent-soft text-accent-ink" : "text-ink-2 hover:bg-sunken")}
            >
              <Thumbnail src={`/templates/${id}.webp`} className="h-9 w-12 rounded-md" />
              {name}
            </button>
          ))}
        </div>
        <div className="flex flex-col lg:h-150 lg:flex-row">
          <div className="relative h-90 flex-1 bg-[#e4e7e8] sm:h-110 lg:h-auto">
            <LazyStage ref={viewport} document={document} label={`${product} in 3D. Drag to rotate it.`} className="h-full" view={[28, 13]} margin={1.2} />
            <div role="toolbar" aria-label="View" className="absolute right-3 bottom-3 flex gap-0.5 rounded-lg border border-line bg-surface p-1 shadow-pop">
              <IconButton label="Zoom in" onClick={() => viewport.current?.zoom(0.82)}>
                <ZoomIn />
              </IconButton>
              <IconButton label="Zoom out" onClick={() => viewport.current?.zoom(1.22)}>
                <ZoomOut />
              </IconButton>
              <IconButton label="Start over" disabled={document === initial} onClick={reset}>
                <RotateCcw />
              </IconButton>
            </div>
          </div>
          <div className="scroll-thin border-line p-4 max-lg:border-t lg:w-88 lg:overflow-y-auto lg:border-l lg:p-5">
            <ConfigurePanel key={product} document={document} unit="cm" onEdit={onEdit} />
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
