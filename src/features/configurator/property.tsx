"use client";

import { ChevronRight } from "lucide-react";
import { Collapsible } from "radix-ui";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { Slider } from "@/components/ui/controls";
import { Tooltip } from "@/components/ui/overlay";
import { cn } from "@/utils/cn";
import { formatLength, fromMm, parseLength, roundForUnit, STEP_MM, type LengthUnit } from "../scene/units";

export function InspectorSection({ title, children, defaultOpen = true, action }: { title: string; children: ReactNode; defaultOpen?: boolean; action?: ReactNode }) {
  return (
    <Collapsible.Root defaultOpen={defaultOpen} className="border-b border-line">
      <div className="flex items-center pr-2.5">
        <Collapsible.Trigger className="group flex h-10 flex-1 items-center gap-1.5 pl-3 text-left font-semibold">
          <ChevronRight className="size-3.5 text-ink-3 transition-transform duration-150 group-data-[state=open]:rotate-90" aria-hidden />
          {title}
        </Collapsible.Trigger>
        {action}
      </div>
      <Collapsible.Content>
        <div className="grid gap-3 px-4 pt-0.5 pb-4">{children}</div>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}

/** Label on the left, control on the right. */
export function PropertyRow({ label, hint, children, htmlFor, className }: { label: ReactNode; hint?: string; children: ReactNode; htmlFor?: string; className?: string }) {
  const text = (
    <label htmlFor={htmlFor} className={cn("truncate text-ink-2", hint && "cursor-help decoration-line-strong decoration-dotted underline-offset-4 hover:underline")}>
      {label}
    </label>
  );
  return (
    <div className={cn("grid min-h-7.5 grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-center gap-3", className)}>
      {hint ? (
        <Tooltip label={hint} side="left">
          {text}
        </Tooltip>
      ) : (
        text
      )}
      <div className="flex min-w-0 items-center justify-end gap-2">{children}</div>
    </div>
  );
}

const inputClass =
  "h-7.5 w-full min-w-0 rounded-md border border-line-strong bg-surface px-2 text-right text-sm transition-colors hover:border-ink-3 focus-visible:border-mark focus-visible:outline-1 focus-visible:outline-offset-0 disabled:opacity-55";

/** Text field that holds a draft while typing and commits on Enter or blur. Escape restores the value. */
function DraftInput({ value, onCommit, onStep, label, id, disabled, className }: { value: string; onCommit: (text: string) => void; onStep: (direction: 1 | -1, large: boolean) => void; label: string; id?: string; disabled?: boolean; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      // Leaving the field commits it, and hands the keyboard back to the editor's shortcuts.
      event.currentTarget.blur();
    } else if (event.key === "Escape") {
      event.stopPropagation();
      setDraft(null);
      event.currentTarget.blur();
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      setDraft(null);
      onStep(event.key === "ArrowUp" ? 1 : -1, event.shiftKey);
    }
  };
  return (
    <input
      id={id}
      aria-label={label}
      inputMode="decimal"
      autoComplete="off"
      disabled={disabled}
      value={draft ?? value}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={onKeyDown}
      className={cn(inputClass, className)}
    />
  );
}

/** Accepts any unit: typing "1.2 m" works while the display is in centimetres. */
export function LengthInput({ label, mm, unit, min = -1e6, max = 1e6, onChange, className, disabled, id }: { label: string; mm: number; unit: LengthUnit; min?: number; max?: number; onChange: (mm: number) => void; className?: string; disabled?: boolean; id?: string }) {
  const set = (value: number) => onChange(Math.min(max, Math.max(min, value)));
  return (
    <DraftInput
      id={id}
      label={label}
      disabled={disabled}
      className={className}
      value={formatLength(mm, unit)}
      onCommit={(text) => {
        const parsed = parseLength(text, unit);
        if (parsed !== null) set(parsed);
      }}
      onStep={(direction, large) => {
        const step = STEP_MM[unit] * (large ? 10 : 1);
        set(Math.round((mm + direction * step) / step) * step);
      }}
    />
  );
}

export function NumberInput({ label, value, min = -Infinity, max = Infinity, step = 1, decimals = 2, suffix = "", onChange, className, disabled, id }: { label: string; value: number; min?: number; max?: number; step?: number; decimals?: number; suffix?: string; onChange: (value: number) => void; className?: string; disabled?: boolean; id?: string }) {
  const set = (next: number) => onChange(Math.min(max, Math.max(min, Number(next.toFixed(decimals)))));
  return (
    <DraftInput
      id={id}
      label={label}
      disabled={disabled}
      className={className}
      value={`${Number(value.toFixed(decimals))}${suffix}`}
      onCommit={(text) => {
        const parsed = Number(text.replace(",", ".").replace(/[^\d.+-]/g, ""));
        if (text.trim() && Number.isFinite(parsed)) set(parsed);
      }}
      onStep={(direction, large) => set(value + direction * step * (large ? 10 : 1))}
    />
  );
}

/** Slider with an exact value next to it. */
export function SliderRow({ label, hint, value, min, max, step = 0.01, decimals = 2, suffix, onChange }: { label: string; hint?: string; value: number; min: number; max: number; step?: number; decimals?: number; suffix?: string; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <PropertyRow label={label} hint={hint} htmlFor={id}>
      <Slider label={label} value={value} min={min} max={max} step={step} onChange={onChange} />
      <NumberInput id={id} label={label} value={value} min={min} max={max} step={step} decimals={decimals} suffix={suffix} onChange={onChange} className="w-14 shrink-0" />
    </PropertyRow>
  );
}

/** Length with a slider, for products whose range is known. */
export function LengthRow({ label, mm, min, max, unit, onChange }: { label: string; mm: number; min: number; max: number; unit: LengthUnit; onChange: (mm: number) => void }) {
  const id = useId();
  // Slide in whole display units, so values stay round.
  const step = STEP_MM[unit] < (max - min) / 20 ? STEP_MM[unit] : (max - min) / 100;
  return (
    <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-center gap-x-3">
      <label htmlFor={id} className="truncate text-ink-2">
        {label}
      </label>
      <div className="flex items-center gap-2.5">
        <Slider label={label} value={Math.min(max, Math.max(min, mm))} min={min} max={max} step={step} onChange={onChange} aria-valuetext={formatLength(mm, unit)} />
        <LengthInput id={id} label={label} mm={mm} unit={unit} min={min} max={max} onChange={onChange} className="w-21 shrink-0" />
      </div>
    </div>
  );
}

export const displayLength = (mm: number, unit: LengthUnit) => roundForUnit(fromMm(mm, unit), unit);
