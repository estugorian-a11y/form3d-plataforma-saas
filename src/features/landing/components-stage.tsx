"use client";

import { produce } from "immer";
import { useMemo, useState } from "react";
import { Slider } from "@/components/ui/controls";
import { cn } from "@/utils/cn";
import { createDocument, createTemplateObject, identity } from "../scene/document/create";
import { setSlotMaterial, templateParts, updatePart } from "../scene/document/operations";
import { material } from "../scene/materials/library";
import type { Vec3 } from "../scene/templates/types";
import { LazyStage } from "./lazy-stage";

/** Where each part of the chair travels when it is taken apart, in millimetres. */
const DIRECTIONS: Record<string, Vec3> = { back: [0, 210, -150], seat: [0, 230, 60], frame: [0, 60, 0], legs: [0, -40, 0], screws: [0, 250, -330] };

const base = (() => {
  const chair = createTemplateObject("chair");
  setSlotMaterial(chair, "seat", material("leather", "aniline", "Cognac"));
  setSlotMaterial(chair, "hardware", material("metal", "brass", "Polished"));
  const document = createDocument([chair]);
  Object.assign(document.lighting, { background: "#171b1c", environment: "studio", environmentIntensity: 0.9, keyIntensity: 1.7, shadows: false });
  return document;
})();
const PARTS = templateParts(base.objects[0]!).map(({ key, name }) => ({ key, name }));
const ACCENT = material("plastic", "gloss", "Petrol");

/** A chair that comes apart into the components people configure. */
export function ComponentsStage() {
  const [spread, setSpread] = useState(0.55);
  const [active, setActive] = useState<string | null>(null);
  const document = useMemo(
    () =>
      produce(base, (draft) => {
        const chair = draft.objects[0]!;
        for (const { key } of PARTS) {
          const [x, y, z] = DIRECTIONS[key] ?? [0, 0, 0];
          updatePart(chair, key, { transform: { ...identity(), position: [x * spread, y * spread, z * spread] }, material: key === active ? { ...ACCENT, color: "#2f8f9d" } : undefined });
        }
      }),
    [spread, active],
  );
  return (
    <div className="grid items-center gap-8 lg:grid-cols-[1fr_19rem]">
      <LazyStage document={document} label="A chair in separate components. Drag to rotate it." className="h-100 sm:h-130" view={[34, 12]} margin={1.06} />
      <div>
        <ul className="grid">
          {PARTS.map(({ key, name }) => (
            <li key={key}>
              <button
                type="button"
                aria-pressed={active === key}
                onClick={() => setActive(active === key ? null : key)}
                onPointerEnter={(event) => event.pointerType === "mouse" && setActive(key)}
                onPointerLeave={(event) => event.pointerType === "mouse" && setActive(null)}
                className={cn("flex w-full items-center justify-between border-b border-white/12 py-3 text-left text-base font-medium transition-colors", active === key ? "text-[#84c9d2]" : "text-white")}
              >
                {name}
                <span className="text-sm font-normal text-white/60">{{ frame: "Wood or metal", seat: "Fabric or leather", back: "Panel or spindle", legs: "Follow the frame", screws: "Metal finish" }[key]}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-7">
          <p className="mb-2 text-sm text-white/70">Take it apart</p>
          <Slider label="Take it apart" value={spread} min={0} max={1} step={0.01} onChange={setSpread} />
        </div>
      </div>
    </div>
  );
}
