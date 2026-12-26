"use client";

import { Fragment, useMemo, useState } from "react";
import { Switch } from "@/components/ui/controls";
import { Modal } from "@/components/ui/overlay";
import { cn } from "@/utils/cn";
import { Thumbnail } from "../projects/thumbnail";
import { describeDocument, type Attribute, type AttributeGroup } from "../scene/document/describe";
import type { SceneDocument } from "../scene/document/schema";
import type { LengthUnit } from "../scene/units";

export interface Comparable {
  id: string;
  name: string;
  state: SceneDocument;
  thumbnailAssetId: string | null;
}

export interface ComparisonRow {
  key: string;
  group: AttributeGroup;
  label: string;
  cells: (Attribute | undefined)[];
  differs: boolean;
}

/** Lines up the attributes of several documents. A missing cell means the option does not apply there. */
export function compare(documents: SceneDocument[], unit: LengthUnit): ComparisonRow[] {
  const described = documents.map((document) => new Map(describeDocument(document, unit).map((attribute) => [attribute.key, attribute])));
  const several = new Set(documents.flatMap((document) => document.objects.map((object) => object.id))).size > 1;
  const rows = new Map<string, ComparisonRow>();
  described.forEach((attributes, column) => {
    for (const [key, attribute] of attributes) {
      const row = rows.get(key) ?? {
        key,
        group: attribute.group,
        label: several && attribute.group !== "Scene" ? `${attribute.object}: ${attribute.label}` : attribute.label,
        cells: documents.map(() => undefined),
        differs: false,
      };
      row.cells[column] = attribute;
      rows.set(key, row);
    }
  });
  const order: AttributeGroup[] = ["Dimensions", "Options", "Materials", "Components", "Placement", "Scene"];
  return [...rows.values()]
    .map((row) => ({ ...row, differs: new Set(row.cells.map((cell) => cell?.value)).size > 1 }))
    .sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
}

const MAX_COLUMNS = 4;

export function CompareDialog({ items, unit, onClose }: { items: Comparable[]; unit: LengthUnit; onClose: () => void }) {
  const [chosen, setChosen] = useState(() => items.slice(0, 3).map((item) => item.id));
  const [onlyDifferences, setOnlyDifferences] = useState(true);
  const columns = items.filter((item) => chosen.includes(item.id));
  const rows = useMemo(() => compare(columns.map((item) => item.state), unit).filter((row) => row.differs || !onlyDifferences), [columns, unit, onlyDifferences]);
  const toggle = (id: string) => setChosen((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id].slice(-MAX_COLUMNS)));

  return (
    <Modal open onOpenChange={(open) => !open && onClose()} title="Compare variants" className="sm:w-[min(60rem,calc(100vw-3rem))]">
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={chosen.includes(item.id)}
            onClick={() => toggle(item.id)}
            className={cn("max-w-52 truncate rounded-md border px-2.5 py-1 text-xs font-medium transition-colors", chosen.includes(item.id) ? "border-accent bg-accent-soft text-accent-ink" : "border-line-strong text-ink-2 hover:bg-sunken")}
          >
            {item.name}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2.5 text-ink-2">
          Only differences
          <Switch checked={onlyDifferences} onCheckedChange={setOnlyDifferences} />
        </label>
      </div>
      {columns.length < 2 ? (
        <p className="py-10 text-center text-ink-2">Choose at least two variants.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-140 table-fixed text-left">
            <thead>
              <tr>
                <th className="w-40" />
                {columns.map((item) => (
                  <th key={item.id} scope="col" className="px-2 pb-3 align-bottom">
                    <Thumbnail assetId={item.thumbnailAssetId} className="aspect-4/3 rounded-md" />
                    <span className="mt-2 block truncate font-semibold">{item.name}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <Fragment key={row.key}>
                  {rows[i - 1]?.group !== row.group && (
                    <tr>
                      <th colSpan={columns.length + 1} scope="colgroup" className="pt-4 pb-1 text-xs font-normal text-ink-3">
                        {row.group}
                      </th>
                    </tr>
                  )}
                  <tr className="border-t border-line">
                    <th scope="row" className="py-2 pr-3 align-top font-normal text-ink-2">
                      {row.label}
                    </th>
                    {row.cells.map((cell, column) => (
                      <td key={column} className={cn("px-2 py-2 align-top", row.differs ? "font-medium" : "text-ink-3")}>
                        {cell ? (
                          <span className="flex items-start gap-2">
                            {cell.color && <span aria-hidden className="mt-1 size-3 shrink-0 rounded-full border border-black/15" style={{ background: cell.color }} />}
                            {cell.value}
                          </span>
                        ) : (
                          <span className="text-ink-3">Not applicable</span>
                        )}
                      </td>
                    ))}
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="py-8 text-center text-ink-2">These variants are identical.</p>}
        </div>
      )}
    </Modal>
  );
}
