import { getTemplate } from "../templates";
import type { SceneObject } from "./schema";

export type Axis = 0 | 1 | 2;
export const AXIS_LABELS = ["Width", "Height", "Depth"] as const;

export interface Dimension {
  axis: Axis;
  label: string;
  /** Current size in millimetres, including the object's scale. */
  mm: number;
  min: number;
  max: number;
}

const MODEL_LIMITS = { min: 0.1, max: 100_000 };

/** The overall dimensions of an object that can be edited. Groups have none of their own. */
export function getDimensions(object: SceneObject): Dimension[] {
  const { source, transform } = object;
  if (source.type === "group") return [];
  if (source.type === "model") {
    return source.size.map((mm, axis) => ({
      axis: axis as Axis,
      label: AXIS_LABELS[axis]!,
      mm: mm * Math.abs(transform.scale[axis]!),
      ...MODEL_LIMITS,
    }));
  }
  return getTemplate(source.templateId).params.flatMap((param) => {
    if (param.type !== "length" || param.axis === undefined) return [];
    const scale = Math.abs(transform.scale[param.axis]);
    return [
      {
        axis: param.axis,
        label: param.label,
        mm: (source.params[param.key] as number) * scale,
        min: param.min * scale,
        max: param.max * scale,
      },
    ];
  });
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Sets one overall dimension. Templates rebuild their geometry; imported models are scaled.
 * With `proportional`, the others follow by the same ratio, and the ratio is limited so that none leaves its range.
 */
export function setDimension(object: SceneObject, axis: Axis, mm: number, proportional: boolean): void {
  const dimensions = getDimensions(object);
  const target = dimensions.find((d) => d.axis === axis);
  if (!target || target.mm === 0 || !Number.isFinite(mm)) return;

  let ratio = clamp(mm, target.min, target.max) / target.mm;
  if (proportional) {
    for (const d of dimensions) if (d.mm > 0) ratio = clamp(ratio, d.min / d.mm, d.max / d.mm);
  }
  for (const d of proportional ? dimensions : [target]) {
    if (object.source.type === "model") {
      object.transform.scale[d.axis] *= ratio;
    } else if (object.source.type === "template") {
      const param = getTemplate(object.source.templateId).params.find((p) => p.type === "length" && p.axis === d.axis)!;
      const value = (object.source.params[param.key] as number) * ratio;
      // Keep the document free of floating point noise.
      object.source.params[param.key] = Math.round(value * 1000) / 1000;
    }
  }
}

/** Turns a scale gesture on a parametric object into new dimensions, so profiles and radii are not distorted. */
export function bakeScale(object: SceneObject): void {
  if (object.source.type !== "template") return;
  const scale = object.transform.scale.map(Math.abs) as [number, number, number];
  object.transform.scale = [1, 1, 1];
  for (const { axis, mm } of getDimensions(object)) setDimension(object, axis, mm * scale[axis], false);
}
