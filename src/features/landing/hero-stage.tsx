"use client";

import { Minus, Plus } from "lucide-react";
import { produce } from "immer";
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "@/utils/cn";
import { MaterialBall } from "../configurator/material-field";
import { createDocument, createTemplateObject } from "../scene/document/create";
import { setDimension } from "../scene/document/dimensions";
import { setSlotMaterial } from "../scene/document/operations";
import { material } from "../scene/materials/library";
import type { ViewportApi } from "../scene/render/viewport";
import { LazyStage } from "./lazy-stage";

const FINISHES = [
  { name: "Cognac leather", upholstery: material("leather", "aniline", "Cognac"), legs: material("wood", "walnut", "Dark") },
  { name: "Petrol velvet", upholstery: material("fabric", "velvet", "Petrol"), legs: material("metal", "brass", "Polished") },
  { name: "Oat linen", upholstery: material("fabric", "linen", "Oat"), legs: material("wood", "oak", "Natural") },
  { name: "Graphite wool", upholstery: material("fabric", "wool", "Graphite"), legs: material("metal", "powder", "Black") },
];
const [MIN, MAX] = [1600, 3000];

export function HeroStage() {
  const viewport = useRef<ViewportApi>(null);
  const [width, setWidth] = useState(2280);
  const [finish, setFinish] = useState(0);
  const base = useMemo(() => {
    const document = createDocument([createTemplateObject("sofa")]);
    document.rendering.resolution = 1.75;
    return document;
  }, []);
  const document = useMemo(
    () =>
      produce(base, (draft) => {
        const sofa = draft.objects[0]!;
        const { upholstery, legs } = FINISHES[finish]!;
        setDimension(sofa, 0, width, false);
        if (sofa.source.type === "template") sofa.source.params.seats = width < 1900 ? 2 : width > 2600 ? 3 : 2;
        setSlotMaterial(sofa, "upholstery", upholstery);
        setSlotMaterial(sofa, "legs", legs);
      }),
    [base, width, finish],
  );

  return (
    <div className="relative flex h-full flex-col">
      <LazyStage ref={viewport} document={document} label="A sofa in 3D. Drag to rotate it." poster="/templates/sofa.webp" className="min-h-0 flex-1" view={[26, 11]} margin={1.32} sway moving />
      <div className="relative z-10 mx-auto w-full max-w-160 px-5 pb-7 sm:px-8 lg:pb-10">
        <WidthLine value={width} onChange={setWidth} />
        <div className="mt-5 flex items-center justify-center gap-2.5">
          {FINISHES.map(({ name, upholstery }, i) => (
            <button key={name} type="button" title={name} aria-label={name} aria-pressed={i === finish} onClick={() => setFinish(i)} className={cn("rounded-full p-0.5 ring-offset-2 ring-offset-[#e4e7e8] transition-shadow", i === finish && "ring-2 ring-[#0d5661]")}>
              <MaterialBall spec={upholstery} />
            </button>
          ))}
          <span className="mx-1 h-6 w-px bg-[#c6cccc]" />
          {[
            { label: "Zoom in", factor: 0.82, icon: <Plus /> },
            { label: "Zoom out", factor: 1.22, icon: <Minus /> },
          ].map(({ label, factor, icon }) => (
            <button key={label} type="button" aria-label={label} onClick={() => viewport.current?.zoom(factor)} className="grid size-9 place-items-center rounded-full bg-white text-[#13191a] transition-colors hover:bg-[#f5f6f6] [&_svg]:size-4">
              {icon}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A dimension line that sets the dimension: drag either end and the sofa is rebuilt at that width. */
function WidthLine({ value, onChange }: { value: number; onChange: (mm: number) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [touched, setTouched] = useState(false);
  const share = 0.5 + ((value - MIN) / (MAX - MIN)) * 0.5;
  const set = (mm: number) => {
    setTouched(true);
    onChange(Math.round(Math.min(MAX, Math.max(MIN, mm)) / 10) * 10);
  };
  const drag = (event: PointerEvent<HTMLElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = track.current!.getBoundingClientRect();
    const half = Math.abs(event.clientX - (box.left + box.width / 2)) / (box.width / 2);
    set(MIN + ((half - 0.5) / 0.5) * (MAX - MIN));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: 50, ArrowUp: 50, ArrowLeft: -50, ArrowDown: -50, PageUp: 200, PageDown: -200 }[event.key];
    if (!step) return;
    event.preventDefault();
    set(value + step);
  };
  const cm = Math.round(value / 10);
  const handle = {
    onPointerDown: (event: PointerEvent<HTMLElement>) => event.currentTarget.setPointerCapture(event.pointerId),
    onPointerMove: drag,
  };
  return (
    <div ref={track} className="relative h-12">
      <div
        role="slider"
        tabIndex={0}
        aria-label="Sofa width"
        aria-valuemin={MIN / 10}
        aria-valuemax={MAX / 10}
        aria-valuenow={cm}
        aria-valuetext={`${cm} centimetres`}
        onKeyDown={onKeyDown}
        className="absolute top-1/2 left-1/2 h-7 -translate-x-1/2 -translate-y-1/2 rounded-sm"
        style={{ width: `${share * 100}%` }}
      >
        <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-[#0e8595]" />
        {(["left", "right"] as const).map((side) => (
          <span key={side} {...handle} className={cn("absolute top-1/2 grid h-11 w-9 -translate-y-1/2 cursor-ew-resize touch-none place-items-center", side === "left" ? "-left-4.5" : "-right-4.5")}>
            <span className="h-6 w-[3px] rounded-full bg-[#0e8595]" />
          </span>
        ))}
        <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-[#e4e7e8] px-3 text-base font-semibold whitespace-nowrap text-[#0a454e]">{cm} cm</span>
      </div>
      <p className={cn("pointer-events-none absolute inset-x-0 -bottom-1.5 text-center text-xs text-[#485254] transition-opacity", touched && "opacity-0")}>Drag the line to change the width</p>
    </div>
  );
}
