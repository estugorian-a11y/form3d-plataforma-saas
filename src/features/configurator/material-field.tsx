"use client";

import { Bookmark, ChevronDown, ImagePlus, RotateCcw, Trash2 } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Popover } from "@/components/ui/overlay";
import { cn } from "@/utils/cn";
import { CATEGORY_LABELS, describeMaterial, findVariant, PRESETS, VARIANTS } from "../scene/materials/library";
import type { MaterialCategory, MaterialSpec } from "../scene/materials/spec";
import { ColorPanel } from "./color-picker";
import { PropertyRow, SliderRow } from "./property";

/** Everything about materials that depends on a workspace. Absent for visitors of a shared product. */
export interface MaterialLibrary {
  saved: { id: string; name: string; spec: MaterialSpec }[];
  save: (name: string, spec: MaterialSpec) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
  uploadTexture: (file: File) => Promise<string | null>;
  textureUrl: (assetId: string) => string;
}

/** A lit ball drawn with CSS: enough to tell gloss from matte at a glance. */
export function MaterialBall({ spec, className }: { spec: MaterialSpec; className?: string }) {
  const shine = 1 - spec.roughness;
  const highlight = `radial-gradient(circle at 34% 28%, rgb(255 255 255 / ${(0.2 + shine * 0.7).toFixed(2)}) 0, transparent ${Math.round(16 + spec.roughness * 46)}%)`;
  const shade = `radial-gradient(circle at 36% 30%, transparent 40%, rgb(0 0 0 / ${spec.metalness > 0.5 ? 0.55 : 0.36}) 100%)`;
  return <span aria-hidden className={cn("block size-8 shrink-0 rounded-full", className)} style={{ background: `${highlight}, ${shade}, ${spec.color}`, opacity: Math.max(0.55, spec.opacity) }} />;
}

export function MaterialCard({ spec, label, selected, onSelect, action }: { spec: MaterialSpec; label: string; selected?: boolean; onSelect: () => void; action?: ReactNode }) {
  return (
    <div className="group/card relative">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={cn("flex w-full flex-col items-center gap-1.5 rounded-md border px-1 pt-2.5 pb-1.5 transition-colors", selected ? "border-accent bg-accent-soft" : "border-transparent hover:bg-sunken")}
      >
        <MaterialBall spec={spec} />
        <span className="w-full truncate text-center text-xs text-ink-2">{label}</span>
      </button>
      {action}
    </div>
  );
}

interface EditorProps {
  spec: MaterialSpec;
  categories: MaterialCategory[];
  onChange: (spec: MaterialSpec, change: string) => void;
  advanced?: boolean;
  library?: MaterialLibrary;
}

/** Choices narrow from category to variant to colour, so only combinations that exist can be picked. */
export function MaterialEditor({ spec, categories, onChange, advanced = false, library }: EditorProps) {
  const variant = findVariant(spec.category, spec.variant);
  const swatches = variant?.colors ?? [];
  const custom = !swatches.some((swatch) => swatch.color.toLowerCase() === spec.color.toLowerCase());
  const presets = PRESETS.filter((preset) => categories.includes(preset.spec.category));
  const saved = library?.saved.filter((item) => categories.includes(item.spec.category)) ?? [];

  return (
    <div className="grid gap-4">
      {categories.length > 1 && (
        <Chips
          label="Material"
          options={categories.map((category) => ({ id: category, label: CATEGORY_LABELS[category] }))}
          value={spec.category}
          onChange={(id) => onChange(VARIANTS[id as MaterialCategory][0]!.spec, "category")}
        />
      )}
      {VARIANTS[spec.category].length > 1 && (
        <Chips
          label={`${CATEGORY_LABELS[spec.category]} type`}
          options={VARIANTS[spec.category].map(({ id, label }) => ({ id, label }))}
          value={spec.variant}
          onChange={(id) => onChange(findVariant(spec.category, id)!.spec, "variant")}
        />
      )}
      <div>
        <p className="mb-2 text-xs text-ink-3">Colour</p>
        <div className="flex flex-wrap items-center gap-2">
          {swatches.map((swatch) => {
            const selected = swatch.color.toLowerCase() === spec.color.toLowerCase();
            return (
              <button
                key={swatch.name}
                type="button"
                title={swatch.name}
                aria-label={swatch.name}
                aria-pressed={selected}
                onClick={() => onChange({ ...spec, color: swatch.color }, "swatch")}
                className={cn("size-6.5 rounded-full border border-black/15 ring-offset-2 ring-offset-surface transition-shadow", selected && "ring-2 ring-accent")}
                style={{ background: swatch.color }}
              />
            );
          })}
          <Popover
            align="end"
            trigger={
              <button
                type="button"
                aria-label="Custom colour"
                title="Custom colour"
                aria-pressed={custom}
                className={cn("size-6.5 rounded-full border border-black/15 ring-offset-2 ring-offset-surface", custom && "ring-2 ring-accent")}
                style={{ background: custom ? spec.color : "conic-gradient(#d35, #db3, #3a5, #39c, #63c, #d35)" }}
              />
            }
          >
            <ColorPanel value={spec.color} onChange={(color) => onChange({ ...spec, color }, "color")} />
          </Popover>
        </div>
      </div>

      {advanced && (
        <>
          <div className="grid gap-2.5 border-t border-line pt-4">
            <SliderRow label="Roughness" hint="0 is polished, 1 is fully matte." value={spec.roughness} min={0} max={1} onChange={(roughness) => onChange({ ...spec, roughness }, "roughness")} />
            <SliderRow label="Metalness" hint="1 for bare metal, 0 for everything else." value={spec.metalness} min={0} max={1} onChange={(metalness) => onChange({ ...spec, metalness }, "metalness")} />
            <SliderRow label="Opacity" value={spec.opacity} min={0.05} max={1} onChange={(opacity) => onChange({ ...spec, opacity }, "opacity")} />
            <SliderRow label="Clear coat" hint="A glossy layer on top, like lacquer." value={spec.clearcoat} min={0} max={1} onChange={(clearcoat) => onChange({ ...spec, clearcoat }, "clearcoat")} />
            <SliderRow label="Texture scale" hint="1 is the real size of the pattern." value={spec.textureScale} min={0.1} max={5} step={0.05} onChange={(textureScale) => onChange({ ...spec, textureScale }, "scale")} />
            <SliderRow label="Relief" hint="Strength of the normal map." value={spec.normalStrength} min={0} max={3} step={0.05} onChange={(normalStrength) => onChange({ ...spec, normalStrength }, "relief")} />
          </div>
          {library && (
            <div className="grid gap-2.5 border-t border-line pt-4">
              <TextureRow label="Texture" assetId={spec.mapAssetId} library={library} onChange={(mapAssetId) => onChange({ ...spec, mapAssetId }, "texture")} />
              <TextureRow label="Normal map" assetId={spec.normalMapAssetId} library={library} onChange={(normalMapAssetId) => onChange({ ...spec, normalMapAssetId }, "normal")} />
            </div>
          )}
          {(presets.length > 1 || library) && (
            <div className="border-t border-line pt-4">
              <p className="mb-1.5 text-xs text-ink-3">Presets</p>
              <div className="grid grid-cols-4 gap-1">
                {presets.map((preset) => (
                  <MaterialCard key={preset.id} spec={preset.spec} label={preset.label} onSelect={() => onChange(preset.spec, "preset")} />
                ))}
                {saved.map((item) => (
                  <MaterialCard
                    key={item.id}
                    spec={item.spec}
                    label={item.name}
                    onSelect={() => onChange(item.spec, "preset")}
                    action={
                      <IconButton label={`Delete ${item.name}`} size="icon-sm" className="absolute -top-1 -right-1 size-5.5 opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100" onClick={() => void library!.remove(item.id)}>
                        <Trash2 className="size-3" />
                      </IconButton>
                    }
                  />
                ))}
              </div>
              {library && <SaveMaterial spec={spec} library={library} />}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SaveMaterial({ spec, library }: { spec: MaterialSpec; library: MaterialLibrary }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const save = async () => {
    if (!name.trim() || pending) return;
    setPending(true);
    if (await library.save(name.trim(), spec)) {
      setOpen(false);
      setName("");
    }
    setPending(false);
  };
  if (!open) {
    return (
      <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => setOpen(true)}>
        <Bookmark />
        Save as custom material
      </Button>
    );
  }
  return (
    <div className="mt-3 flex gap-2">
      <Input aria-label="Material name" value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => event.key === "Enter" && void save()} placeholder={describeMaterial(spec)} maxLength={80} autoFocus className="h-8" />
      <Button variant="primary" size="sm" className="h-8" pending={pending} disabled={!name.trim()} onClick={save}>
        Save
      </Button>
    </div>
  );
}

function TextureRow({ label, assetId, library, onChange }: { label: string; assetId: string | null; library: MaterialLibrary; onChange: (assetId: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setPending(true);
    const id = await library.uploadTexture(file);
    setPending(false);
    if (id) onChange(id);
  };
  return (
    <PropertyRow label={label}>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ""; }} />
      {assetId && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- private file, served with the session */}
          <img src={library.textureUrl(assetId)} alt="" className="size-7 rounded border border-line object-cover" />
          <IconButton label={`Remove ${label.toLowerCase()}`} size="icon-sm" onClick={() => onChange(null)}>
            <Trash2 />
          </IconButton>
        </>
      )}
      <Button size="sm" pending={pending} onClick={() => input.current?.click()}>
        {!pending && <ImagePlus />}
        {assetId ? "Replace" : "Upload"}
      </Button>
    </PropertyRow>
  );
}

function Chips({ label, options, value, onChange }: { label: string; options: { id: string; label: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div>
      <p className="mb-2 text-xs text-ink-3">{label}</p>
      <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={option.id === value}
            onClick={() => onChange(option.id)}
            className={cn("h-7 rounded-md border px-2.5 text-xs font-medium transition-colors", option.id === value ? "border-accent bg-accent-soft text-accent-ink" : "border-line-strong text-ink-2 hover:bg-sunken hover:text-ink")}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** One material choice: a summary that opens into the editor. */
export function MaterialField({ label, open, onOpenChange, onReset, ...editor }: EditorProps & { label: string; open: boolean; onOpenChange: (open: boolean) => void; onReset?: () => void }) {
  return (
    <div className={cn("rounded-lg border transition-colors", open ? "border-line-strong" : "border-line")}>
      <button type="button" aria-expanded={open} onClick={() => onOpenChange(!open)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-sunken">
        <MaterialBall spec={editor.spec} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{label}</span>
          <span className="block truncate text-xs text-ink-3">{describeMaterial(editor.spec)}</span>
        </span>
        <ChevronDown aria-hidden className={cn("size-4 text-ink-3 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="animate-fade-in px-3 pt-1.5 pb-3.5">
          <MaterialEditor {...editor} />
          {onReset && (
            <Button variant="ghost" size="sm" className="mt-3 -ml-2" onClick={onReset}>
              <RotateCcw />
              Use the product&apos;s material
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
