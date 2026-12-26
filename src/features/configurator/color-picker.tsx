"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { Input } from "@/components/ui/field";
import { Popover } from "@/components/ui/overlay";
import { cn } from "@/utils/cn";
import { hexToHsv, hsvToHex, normalizeHex, type Hsv } from "./color";

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Position of a pointer inside an element, from 0 to 1 on both axes. */
function fraction(event: PointerEvent<HTMLElement>): [number, number] {
  const box = event.currentTarget.getBoundingClientRect();
  return [clamp((event.clientX - box.left) / box.width), clamp((event.clientY - box.top) / box.height)];
}

export function ColorPanel({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  // Hue is kept apart from the value, because grey and black have none and the handle would jump.
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value));
  const [text, setText] = useState<string | null>(null);
  const current = hsvToHex(hsv) === value.toLowerCase() ? hsv : { ...hexToHsv(value), h: hexToHsv(value).s ? hexToHsv(value).h : hsv.h };

  const update = (patch: Partial<Hsv>) => {
    const next = { ...current, ...patch };
    setHsv(next);
    onChange(hsvToHex(next));
  };
  const drag = (apply: (x: number, y: number) => void) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      apply(...fraction(event));
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => event.currentTarget.hasPointerCapture(event.pointerId) && apply(...fraction(event)),
  });
  const onAreaKey = (event: KeyboardEvent) => {
    const step = event.shiftKey ? 0.1 : 0.02;
    const moves: Record<string, Partial<Hsv>> = {
      ArrowLeft: { s: clamp(current.s - step) },
      ArrowRight: { s: clamp(current.s + step) },
      ArrowUp: { v: clamp(current.v + step) },
      ArrowDown: { v: clamp(current.v - step) },
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    update(move);
  };

  return (
    <div className="w-52">
      <div
        role="slider"
        tabIndex={0}
        aria-label="Saturation and brightness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(current.s * 100)}
        aria-valuetext={`Saturation ${Math.round(current.s * 100)}%, brightness ${Math.round(current.v * 100)}%`}
        className="relative h-32 cursor-crosshair touch-none rounded-md"
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${current.h} 100% 50%))` }}
        onKeyDown={onAreaKey}
        {...drag((x, y) => update({ s: x, v: 1 - y }))}
      >
        <span className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.35)]" style={{ left: `${current.s * 100}%`, top: `${(1 - current.v) * 100}%`, background: value }} />
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(current.h)}
        className="relative mt-3 h-3 cursor-ew-resize touch-none rounded-full"
        style={{ background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" }}
        onKeyDown={(event) => {
          const direction = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
          if (!direction) return;
          event.preventDefault();
          update({ h: (current.h + direction * (event.shiftKey ? 15 : 3) + 360) % 360 });
        }}
        {...drag((x) => update({ h: Math.min(359.9, x * 360) }))}
      >
        <span className="pointer-events-none absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.35)]" style={{ left: `${(current.h / 360) * 100}%`, background: `hsl(${current.h} 100% 50%)` }} />
      </div>
      <Input
        aria-label="Hex colour"
        value={text ?? value}
        spellCheck={false}
        className="mt-3 h-8"
        onChange={(event) => {
          setText(event.target.value);
          const hex = normalizeHex(event.target.value);
          if (hex) onChange(hex);
        }}
        onBlur={() => setText(null)}
      />
    </div>
  );
}

export function ColorPicker({ label, value, onChange, className }: { label: string; value: string; onChange: (hex: string) => void; className?: string }) {
  return (
    <Popover
      align="end"
      trigger={
        <button type="button" aria-label={`${label}: ${value}`} className={cn("flex h-7.5 items-center gap-2 rounded-md border border-line-strong bg-surface pr-2.5 pl-1 text-xs hover:border-ink-3", className)}>
          <span className="size-5 rounded border border-black/15" style={{ background: value }} />
          {value}
        </button>
      }
    >
      <ColorPanel value={value} onChange={onChange} />
    </Popover>
  );
}
