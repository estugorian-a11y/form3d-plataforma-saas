"use client";

import dynamic from "next/dynamic";
import { useMemo, useRef } from "react";
import type { ViewportApi } from "./render/viewport";
import { createDocument, createTemplateObject } from "./document/create";
import { setParam, setSlotMaterial } from "./document/operations";
import { material } from "./materials/library";
import type { MaterialCategory } from "./materials/spec";
import type { ParamValue } from "./templates/types";

const Viewport = dynamic(() => import("./render/viewport").then((m) => m.Viewport), { ssr: false });

interface Options {
  params?: Record<string, ParamValue>;
  slots?: Record<string, [MaterialCategory, string, string]>;
  view?: [number, number];
  margin?: number;
  background?: string;
}

/** One product on a plain background, with a hook for scripts to capture it. */
export function RenderTemplate({ template, options }: { template: string; options: Options }) {
  const viewport = useRef<ViewportApi>(null);
  const document = useMemo(() => {
    const object = createTemplateObject(template);
    for (const [key, value] of Object.entries(options.params ?? {})) setParam(object, key, value);
    for (const [slot, [category, variant, color]] of Object.entries(options.slots ?? {})) setSlotMaterial(object, slot, material(category, variant, color));
    const doc = createDocument([object]);
    doc.lighting.shadowQuality = "high";
    doc.rendering.resolution = 2;
    if (options.background) doc.lighting.background = options.background;
    return doc;
  }, [template, options]);

  const onReady = () => {
    const capture = async (width: number, height: number) => {
      const blob = await viewport.current?.capture({ width, height, quality: 0.88 });
      return blob ? Array.from(new Uint8Array(await blob.arrayBuffer())) : null;
    };
    Object.assign(window, { __capture: capture });
  };
  return (
    <div className="h-dvh">
      <Viewport ref={viewport} document={document} label={template} className="h-full" view={options.view} margin={options.margin} onReady={onReady} />
    </div>
  );
}
