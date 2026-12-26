"use client";

import { useState } from "react";
import { Segmented } from "@/components/ui/controls";
import { Select } from "@/components/ui/field";
import { DimensionControls, hasOptions, MaterialControls, OptionControls, type EditObject } from "../configurator/product-controls";
import type { SceneDocument, SceneObject } from "../scene/document/schema";
import { getTemplate } from "../scene/templates";
import type { LengthUnit } from "../scene/units";

type Edit = (objectId: string) => EditObject;
type Tab = "materials" | "options" | "size";

export const configurableObjects = (document: SceneDocument): SceneObject[] =>
  document.objects.filter((object) => object.visible && object.source.type === "template" && getTemplate(object.source.templateId).kind === "product");

/** The essentials for whoever is choosing a product: materials, components and size, one at a time. */
export function ConfigurePanel({ document, unit, onEdit, allowMaterials = true, allowOptions = true }: { document: SceneDocument; unit: LengthUnit; onEdit: Edit; allowMaterials?: boolean; allowOptions?: boolean }) {
  const objects = configurableObjects(document);
  const [chosen, setChosen] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("materials");
  const object = objects.find((item) => item.id === chosen) ?? objects[0];
  if (!object) return null;

  const tabs: { value: Tab; label: string }[] = [
    ...(allowMaterials ? [{ value: "materials" as const, label: "Materials" }] : []),
    ...(allowOptions && hasOptions(object) ? [{ value: "options" as const, label: "Components" }] : []),
    ...(allowOptions ? [{ value: "size" as const, label: "Size" }] : []),
  ];
  if (!tabs.length) return null;
  const active = tabs.some((item) => item.value === tab) ? tab : tabs[0]!.value;
  const edit = onEdit(object.id);

  return (
    <div className="grid gap-4">
      {objects.length > 1 && (
        <Select aria-label="Product" value={object.id} onChange={(event) => setChosen(event.target.value)}>
          {objects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </Select>
      )}
      {tabs.length > 1 && <Segmented label="What to change" value={active} onChange={setTab} options={tabs} />}
      {active === "materials" && <MaterialControls key={object.id} object={object} onEdit={edit} />}
      {active === "options" && <OptionControls object={object} unit={unit} onEdit={edit} />}
      {active === "size" && <DimensionControls key={object.id} object={object} unit={unit} onEdit={edit} />}
    </div>
  );
}
