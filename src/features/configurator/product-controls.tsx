"use client";

import { Link2, Link2Off } from "lucide-react";
import { useId, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { Segmented, Switch } from "@/components/ui/controls";
import { Select } from "@/components/ui/field";
import { Tooltip } from "@/components/ui/overlay";
import { getDimensions, setDimension } from "../scene/document/dimensions";
import { setParam, setSlotMaterial } from "../scene/document/operations";
import type { SceneObject } from "../scene/document/schema";
import { describeMaterial } from "../scene/materials/library";
import { availableCategories, availableOptions, availableParams, availableSlots, type Selection } from "../scene/rules";
import { getTemplate } from "../scene/templates";
import type { ParamDef } from "../scene/templates/types";
import type { LengthUnit } from "../scene/units";
import { LengthInput, LengthRow, NumberInput, PropertyRow } from "./property";
import { MaterialField, type MaterialLibrary } from "./material-field";

/** Reports a change as a function to run on the object, so the same controls work with undo, in the viewer and on the landing page. */
export type EditObject = (change: { label: string; key: string; kind: "dimension" | "option" | "material"; detail?: string }, recipe: (object: SceneObject) => void) => void;

interface Props {
  object: SceneObject;
  unit: LengthUnit;
  onEdit: EditObject;
  disabled?: boolean;
}

export function DimensionControls({ object, unit, onEdit }: Props) {
  const [linked, setLinked] = useState(object.source.type === "model");
  const dimensions = getDimensions(object);
  if (!dimensions.length) return null;
  const sliders = object.source.type === "template" && getTemplate(object.source.templateId).kind === "product";
  const change = (axis: 0 | 1 | 2, label: string) => (mm: number) =>
    onEdit({ label: `${label}`, key: `dimension:${axis}`, kind: "dimension", detail: label }, (target) => setDimension(target, axis, mm, linked));
  return (
    <div className="grid gap-2.5">
      {dimensions.map((d) =>
        sliders ? (
          <LengthRow key={d.axis} label={d.label} mm={d.mm} min={d.min} max={d.max} unit={unit} onChange={change(d.axis, d.label)} />
        ) : (
          <PropertyRow key={d.axis} label={d.label}>
            <LengthInput label={d.label} mm={d.mm} min={d.min} max={d.max} unit={unit} onChange={change(d.axis, d.label)} />
          </PropertyRow>
        ),
      )}
      {dimensions.length > 1 && (
        <div className="flex items-center justify-between text-ink-2">
          Keep proportions
          <Tooltip label={linked ? "Sides change together" : "Sides change independently"} side="left">
            <IconButton label="Keep proportions" active={linked} size="icon-sm" onClick={() => setLinked(!linked)}>
              {linked ? <Link2 /> : <Link2Off />}
            </IconButton>
          </Tooltip>
        </div>
      )}
    </div>
  );
}

function OptionControl({ param, selection, unit, onChange }: { param: ParamDef; selection: Selection; unit: LengthUnit; onChange: (value: number | string | boolean) => void }) {
  const id = useId();
  const value = selection.params[param.key];
  switch (param.type) {
    case "toggle":
      return (
        <PropertyRow label={param.label} htmlFor={id}>
          <Switch id={id} checked={value as boolean} onCheckedChange={onChange} />
        </PropertyRow>
      );
    case "length":
      return <LengthRow label={param.label} mm={value as number} min={param.min} max={param.max} unit={unit} onChange={onChange} />;
    case "count":
      return param.max - param.min <= 4 ? (
        <div className="grid gap-1.5">
          <span className="text-ink-2">{param.label}</span>
          <Segmented
            label={param.label}
            value={String(value)}
            onChange={(next) => onChange(Number(next))}
            options={Array.from({ length: param.max - param.min + 1 }, (_, i) => ({ value: String(param.min + i), label: String(param.min + i) }))}
          />
        </div>
      ) : (
        <PropertyRow label={param.label} htmlFor={id}>
          <NumberInput id={id} label={param.label} value={value as number} min={param.min} max={param.max} decimals={0} onChange={onChange} className="w-21" />
        </PropertyRow>
      );
    case "choice": {
      const options = availableOptions(param, selection);
      const compact = options.length <= 4 && options.reduce((sum, option) => sum + option.label.length, 0) <= 30;
      return compact ? (
        <div className="grid gap-1.5">
          <span className="text-ink-2">{param.label}</span>
          <Segmented label={param.label} value={value as string} onChange={onChange} options={options.map((option) => ({ value: option.value, label: option.label }))} />
        </div>
      ) : (
        <PropertyRow label={param.label} htmlFor={id}>
          <Select id={id} value={value as string} onChange={(event) => onChange(event.target.value)} className="[&_select]:h-7.5">
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </PropertyRow>
      );
    }
  }
}

export function hasOptions(object: SceneObject): boolean {
  if (object.source.type !== "template") return false;
  return availableParams(getTemplate(object.source.templateId), object.source).some((param) => !(param.type === "length" && param.axis !== undefined));
}

export function OptionControls({ object, unit, onEdit }: Props) {
  if (object.source.type !== "template") return null;
  const { source } = object;
  const params = availableParams(getTemplate(source.templateId), source).filter((param) => !(param.type === "length" && param.axis !== undefined));
  return (
    <div className="grid gap-3.5">
      {params.map((param) => (
        <OptionControl
          key={param.key}
          param={param}
          selection={source}
          unit={unit}
          onChange={(value) => {
            const shown = param.type === "choice" ? param.options.find((o) => o.value === value)?.label : param.type === "toggle" ? (value ? "On" : "Off") : undefined;
            onEdit({ label: param.label, key: `option:${param.key}`, kind: "option", detail: shown ? `${param.label}: ${shown}` : param.label }, (target) => setParam(target, param.key, value));
          }}
        />
      ))}
    </div>
  );
}

export function MaterialControls({ object, onEdit, advanced, library }: Omit<Props, "unit"> & { advanced?: boolean; library?: MaterialLibrary }) {
  const [open, setOpen] = useState<string | null>(null);
  if (object.source.type !== "template") return null;
  const { source } = object;
  const slots = availableSlots(getTemplate(source.templateId), source);
  return (
    <div className="grid gap-2">
      {slots.map((slot) => (
        <MaterialField
          key={slot.key}
          label={slot.label}
          spec={source.slots[slot.key]!}
          categories={availableCategories(slot, source)}
          open={open === slot.key}
          onOpenChange={(next) => setOpen(next ? slot.key : null)}
          advanced={advanced}
          library={library}
          onChange={(spec, change) =>
            onEdit({ label: `${slot.label} material`, key: `material:${slot.key}:${change}`, kind: "material", detail: describeMaterial(spec) }, (target) => setSlotMaterial(target, slot.key, spec))
          }
        />
      ))}
    </div>
  );
}
