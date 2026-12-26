"use client";

import { Button } from "@/components/ui/button";
import { Segmented, Switch } from "@/components/ui/controls";
import { Select } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { ColorPicker } from "../configurator/color-picker";
import { InspectorSection, LengthInput, PropertyRow, SliderRow } from "../configurator/property";
import type { SceneDocument } from "../scene/document/schema";
import { DEFAULT_FOV } from "../scene/render/camera-rig";
import { useEditor, useEditorActions, useEditorContext } from "./context";
import { InspectorHeader } from "./inspector";
import { useEffect, useState } from "react";
import type { CameraState } from "../scene/document/schema";

const ENVIRONMENT_LABELS = { studio: "Studio", soft: "Soft", contrast: "Contrast", daylight: "Daylight" } as const;

/** Shown when nothing is selected: how the product is lit, framed and rendered. */
export function SceneSettings() {
  const advanced = useEditor((state) => state.mode === "advanced");
  const { lighting, rendering } = useEditor((state) => state.document);
  const actions = useEditorActions();
  const set = (label: string, key: string, recipe: (document: SceneDocument) => void) => actions.edit(label, recipe, `scene:${key}`);

  return (
    <>
      <InspectorHeader title="Scene" subtitle="Light, camera and background" />
      <InspectorSection title="Lighting">
        <Segmented
          label="Environment"
          value={lighting.environment}
          onChange={(environment) => set("Change environment", "environment", (doc) => void (doc.lighting.environment = environment))}
          options={(Object.keys(ENVIRONMENT_LABELS) as (keyof typeof ENVIRONMENT_LABELS)[]).map((value) => ({ value, label: ENVIRONMENT_LABELS[value] }))}
        />
        <SliderRow label="Brightness" hint="Light and reflections from the surroundings." value={lighting.environmentIntensity} min={0} max={3} step={0.05} onChange={(value) => set("Change brightness", "environmentIntensity", (doc) => void (doc.lighting.environmentIntensity = value))} />
        <PropertyRow label="Background">
          <ColorPicker label="Background" value={lighting.background} onChange={(value) => set("Change background", "background", (doc) => void (doc.lighting.background = value))} />
        </PropertyRow>
        <PropertyRow label="Shadows">
          <Switch aria-label="Shadows" checked={lighting.shadows} onCheckedChange={(value) => set("Change shadows", "shadows", (doc) => void (doc.lighting.shadows = value))} />
        </PropertyRow>
        {advanced && (
          <>
            <SliderRow label="Key light" hint="The main light. It casts the shadow." value={lighting.keyIntensity} min={0} max={6} step={0.05} onChange={(value) => set("Change key light", "key", (doc) => void (doc.lighting.keyIntensity = value))} />
            <SliderRow label="Key angle" value={lighting.keyAngle} min={-180} max={180} step={1} decimals={0} suffix="°" onChange={(value) => set("Turn key light", "keyAngle", (doc) => void (doc.lighting.keyAngle = value))} />
            <SliderRow label="Fill light" hint="Lifts the dark side. Casts no shadow." value={lighting.fillIntensity} min={0} max={4} step={0.05} onChange={(value) => set("Change fill light", "fill", (doc) => void (doc.lighting.fillIntensity = value))} />
            <PropertyRow label="Shadow quality">
              <Select aria-label="Shadow quality" className="[&_select]:h-7.5" value={lighting.shadowQuality} disabled={!lighting.shadows} onChange={(event) => set("Change shadow quality", "shadowQuality", (doc) => void (doc.lighting.shadowQuality = event.target.value as typeof lighting.shadowQuality))}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </Select>
            </PropertyRow>
          </>
        )}
      </InspectorSection>
      <CameraSection advanced={advanced} />
      {advanced && (
        <>
          <InspectorSection title="Rendering">
            <SliderRow label="Resolution" hint="Pixels drawn per screen pixel." value={rendering.resolution} min={0.5} max={3} step={0.25} onChange={(value) => set("Change resolution", "resolution", (doc) => void (doc.rendering.resolution = value))} />
            <PropertyRow label="Anti-aliasing" hint="Smooths edges. The view restarts briefly.">
              <Switch aria-label="Anti-aliasing" checked={rendering.antialias} onCheckedChange={(value) => set("Change anti-aliasing", "antialias", (doc) => void (doc.rendering.antialias = value))} />
            </PropertyRow>
            <PropertyRow label="Ambient occlusion" hint="Darkens creases and contact points. Demanding on phones.">
              <Switch aria-label="Ambient occlusion" checked={rendering.ambientOcclusion} onCheckedChange={(value) => set("Change ambient occlusion", "ao", (doc) => void (doc.rendering.ambientOcclusion = value))} />
            </PropertyRow>
          </InspectorSection>
          <InspectorSection title="Performance">
            <PropertyRow label="Level of detail" hint="Shows simplified imported meshes when they are small on screen.">
              <Switch aria-label="Level of detail" checked={rendering.lod} onCheckedChange={(value) => set("Change level of detail", "lod", (doc) => void (doc.rendering.lod = value))} />
            </PropertyRow>
            <PropertyRow label="Texture limit" hint="Larger images are scaled down before they reach the graphics card.">
              <Select aria-label="Texture limit" className="[&_select]:h-7.5" value={rendering.maxTextureSize} onChange={(event) => set("Change texture limit", "textures", (doc) => void (doc.rendering.maxTextureSize = Number(event.target.value) as 2048))}>
                {[512, 1024, 2048, 4096].map((size) => (
                  <option key={size} value={size}>
                    {size} px
                  </option>
                ))}
              </Select>
            </PropertyRow>
            <p className="text-xs text-ink-3">To reduce the file itself, select an imported model and choose Optimise.</p>
          </InspectorSection>
        </>
      )}
    </>
  );
}

function CameraSection({ advanced }: { advanced: boolean }) {
  const { viewport, unit } = useEditorContext();
  const saved = useEditor((state) => state.document.camera);
  const actions = useEditorActions();
  const [live, setLive] = useState<CameraState | null>(null);

  // The camera moves outside React, so the fields follow it at a relaxed pace while they are visible.
  useEffect(() => {
    if (!advanced) return;
    const read = () => {
      const next = viewport.current?.read();
      if (next) setLive((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
    };
    const timer = setInterval(read, 250);
    return () => clearInterval(timer);
  }, [advanced, viewport]);

  const fov = saved?.fov ?? live?.fov ?? DEFAULT_FOV;
  const distance = live ? Math.hypot(...live.position.map((v, i) => v - live.target[i]!)) : 0;
  const move = (patch: Partial<CameraState>) => {
    const current = viewport.current?.read();
    if (current) viewport.current?.apply({ ...current, ...patch }, true);
  };
  const saveView = () => {
    const camera = viewport.current?.read();
    if (!camera) return;
    actions.edit("Set default view", (doc) => void (doc.camera = camera));
    toast("Default view saved");
  };

  return (
    <InspectorSection title="Camera">
      {advanced && live && (
        <>
          <SliderRow
            label="Field of view"
            hint="Small values flatten perspective, like a long lens."
            value={fov}
            min={12}
            max={90}
            step={1}
            decimals={0}
            suffix="°"
            onChange={(value) => {
              move({ fov: value });
              const camera = viewport.current?.read();
              if (camera) actions.edit("Change field of view", (doc) => void (doc.camera = { ...(doc.camera ?? camera), fov: value }), "camera:fov");
            }}
          />
          <PropertyRow label="Distance">
            <LengthInput
              label="Distance"
              mm={distance}
              min={1}
              unit={unit}
              onChange={(mm) => move({ position: live.position.map((v, i) => live.target[i]! + ((v - live.target[i]!) * mm) / (distance || 1)) as CameraState["position"] })}
            />
          </PropertyRow>
          <div>
            <p className="mb-1.5 text-ink-2">Position</p>
            <div className="grid grid-cols-3 gap-1.5">
              {([0, 1, 2] as const).map((axis) => (
                <LengthInput
                  key={axis}
                  label={`Camera ${"XYZ"[axis]}`}
                  mm={live.position[axis]}
                  unit={unit}
                  className="text-xs"
                  onChange={(mm) => move({ position: live.position.map((v, i) => (i === axis ? mm : v)) as CameraState["position"] })}
                />
              ))}
            </div>
          </div>
        </>
      )}
      <div className="flex gap-2">
        <Button size="sm" className="flex-1" onClick={saveView}>
          Set as default view
        </Button>
        {saved && (
          <Button size="sm" variant="ghost" onClick={() => actions.edit("Clear default view", (doc) => void (doc.camera = null))}>
            Clear
          </Button>
        )}
      </div>
      <p className="text-xs text-ink-3">{saved ? "Visitors start from the view you saved." : "Visitors start from an automatic view that fits the product."}</p>
    </InspectorSection>
  );
}
