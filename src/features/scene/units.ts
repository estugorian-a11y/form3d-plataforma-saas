/** All lengths in a scene document are millimetres. Units only affect input and display. */
export const UNITS = ["mm", "cm", "m", "in", "ft"] as const;
export type LengthUnit = (typeof UNITS)[number];

const MM_PER_UNIT: Record<LengthUnit, number> = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };
const DECIMALS: Record<LengthUnit, number> = { mm: 0, cm: 1, m: 3, in: 2, ft: 3 };

export const UNIT_LABELS: Record<LengthUnit, string> = {
  mm: "Millimetres",
  cm: "Centimetres",
  m: "Metres",
  in: "Inches",
  ft: "Feet",
};

export const fromMm = (mm: number, unit: LengthUnit) => mm / MM_PER_UNIT[unit];
export const toMm = (value: number, unit: LengthUnit) => value * MM_PER_UNIT[unit];

export function roundForUnit(value: number, unit: LengthUnit): number {
  const factor = 10 ** DECIMALS[unit];
  const rounded = Math.round(value * factor) / factor;
  return rounded === 0 ? 0 : rounded;
}

export const formatLength = (mm: number, unit: LengthUnit) =>
  `${roundForUnit(fromMm(mm, unit), unit).toLocaleString("en", { maximumFractionDigits: DECIMALS[unit] })} ${unit}`;

const SUFFIXES: Record<string, LengthUnit> = {
  mm: "mm",
  cm: "cm",
  m: "m",
  in: "in",
  '"': "in",
  ft: "ft",
  "'": "ft",
};

/** Parses "120", "1.2m", "47 1/2 in" or `4' 2"`. A bare number uses the fallback unit. Returns millimetres. */
export function parseLength(input: string, fallback: LengthUnit): number | null {
  const text = input.trim().toLowerCase().replace(",", ".");
  if (!text) return null;
  const pattern = /(-?\d*\.?\d+)(?:\s+(\d+)\/(\d+))?\s*(mm|cm|m|in|ft|"|')?\s*/y;
  let total = 0;
  let bare = false;
  while (pattern.lastIndex < text.length) {
    const match = pattern.exec(text);
    // "4 ft 2 in" adds up, but "1.2.3" or "4 5" is a mistake.
    if (!match || bare) return null;
    bare = !match[4];
    const whole = Number(match[1]);
    const fraction = match[2] && Number(match[3]) ? Number(match[2]) / Number(match[3]) : 0;
    total += toMm(whole + Math.sign(whole || 1) * fraction, match[4] ? SUFFIXES[match[4]]! : fallback);
  }
  return Number.isFinite(total) ? total : null;
}

/** Slider and arrow-key increments that feel natural in each unit, in millimetres. */
export const STEP_MM: Record<LengthUnit, number> = { mm: 1, cm: 10, m: 10, in: 25.4, ft: 25.4 };
