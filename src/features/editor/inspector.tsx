"use client";

import { Copy, FolderInput, Gauge, Group, RefreshCw, Trash2, Ungroup } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Segmented, Switch } from "@/components/ui/controls";
import { Notice } from "@/components/ui/feedback";
import { toast } from "@/components/ui/toast";
import { DimensionControls, hasOptions, MaterialControls, OptionControls, type EditObject } from "../configurator/product-controls";
import { MaterialField, type MaterialLibrary } from "../configurator/material-field";
import { InspectorSection, LengthInput, NumberInput, PropertyRow } from "../configurator/property";
import { deleteMaterial, saveMaterial } from "../library/actions";
import { uploadTexture, UploadError } from "../library/upload";
import { runAction } from "@/hooks/use-action";
import { formatNumber, pluralize } from "@/utils/format";
import { identity } from "../scene/document/create";
import { groupObjects, ungroup } from "../scene/document/grouping";
import { duplicateObjects, findObject, isLocked, removeObjects, replaceSource, templateParts, updatePart } from "../scene/document/operations";
import type { SceneObject, Transform } from "../scene/document/schema";
import { MATERIAL_CATEGORIES, type MaterialSpec } from "../scene/materials/spec";
import { getTemplate } from "../scene/templates";
import { ConfigurationsPanel } from "../configurations/panel";
import { VersionsPanel } from "../versions/panel";
import { useEditor, useEditorActions, useEditorContext } from "./context";
import { SceneSettings } from "./scene-settings";

/** Workspace materials and texture uploads, wired to the editor. */
export function useMaterialLibrary(): MaterialLibrary | undefined {
  const { workspace, materials, setMaterials, editable } = useEditorContext();
  return useMemo(() => {
    if (!editable) return undefined;
    return {
      saved: materials,
      async save(name, spec) {
        const result = await runAction(saveMaterial({ workspaceId: workspace.id, name, spec: { ...spec, name } }), "Material saved");
        if (result) setMaterials((current) => [result.data, ...current]);
        return Boolean(result);
      },
      async remove(id) {
        if (await runAction(deleteMaterial({ workspaceId: workspace.id, id }), "Material deleted")) setMaterials((current) => current.filter((item) => item.id !== id));
      },
      async uploadTexture(file) {
        try {
          return await uploadTexture(workspace.id, file);
        } catch (error) {
          toast.error(error instanceof UploadError ? error.message : "The image could not be uploaded.");
          return null;
        }
      },
      textureUrl: (id) => `/api/files/${id}`,
    };
  }, [workspace.id, materials, setMaterials, editable]);
}

export function useObjectEdit(objectId: string): EditObject {
  const { store } = useEditorContext();
  return useMemo(
    () => (change, recipe) =>
      store.getState().edit(
        change.label,
        (doc) => {
          const target = findObject(doc, objectId);
          if (target && !isLocked(doc, objectId)) recipe(target);
        },
        `${objectId}:${change.key}`,
      ),
    [store, objectId],
  );
}

export function Inspector() {
  const { editable } = useEditorContext();
  const panel = useEditor((state) => state.panel);
  const actions = useEditorActions();
  return (
    <aside aria-label="Inspector" className="flex w-78 shrink-0 flex-col border-l border-line bg-surface">
      <div className="border-b border-line p-2">
        <Segmented
          label="Panel"
          value={panel}
          onChange={actions.setPanel}
          options={[
            { value: "design", label: "Design" },
            { value: "configurations", label: "Variants" },
            { value: "versions", label: "Versions" },
          ]}
        />
      </div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        {panel === "design" ? (
          <fieldset disabled={!editable} className="contents">
            <Design />
          </fieldset>
        ) : panel === "configurations" ? (
          <ConfigurationsPanel />
        ) : (
          <VersionsPanel />
        )}
      </div>
    </aside>
  );
}

function Design() {
  const selection = useEditor((state) => state.selection);
  const document = useEditor((state) => state.document);
  if (selection.part) {
    const object = findObject(document, selection.part.objectId);
    if (object) return <PartInspector key={`${object.id}/${selection.part.key}`} object={object} partKey={selection.part.key} />;
  }
  if (selection.objectIds.length > 1) return <MultiInspector ids={selection.objectIds} />;
  const object = selection.objectIds[0] ? findObject(document, selection.objectIds[0]) : undefined;
  return object ? <ObjectInspector key={object.id} object={object} /> : <SceneSettings />;
}

export function InspectorHeader({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) {
  const mode = useEditor((state) => state.mode);
  const actions = useEditorActions();
  return (
    <header className="border-b border-line px-4 pt-3.5 pb-3">
      <h2 className="heading truncate text-base">{title}</h2>
      <p className="truncate text-xs text-ink-3">{subtitle}</p>
      <Segmented
        label="Level of detail"
        size="sm"
        className="mt-3"
        value={mode}
        onChange={actions.setMode}
        options={[
          { value: "basic", label: "Basic" },
          { value: "advanced", label: "Advanced" },
        ]}
      />
      {children}
    </header>
  );
}

function ObjectInspector({ object }: { object: SceneObject }) {
  const { unit } = useEditorContext();
  const advanced = useEditor((state) => state.mode === "advanced");
  const locked = useEditor((state) => isLocked(state.document, object.id));
  const actions = useEditorActions();
  const library = useMaterialLibrary();
  const edit = useObjectEdit(object.id);
  const { source } = object;
  const kind = source.type === "group" ? "Group" : source.type === "model" ? "Imported model" : getTemplate(source.templateId).name;

  return (
    <>
      <InspectorHeader title={object.name} subtitle={kind} />
      {locked && (
        <div className="px-4 pt-3">
          <Notice>This object is locked. Unlock it in the object list to make changes.</Notice>
        </div>
      )}
      <fieldset disabled={locked} className="contents">
        {source.type !== "group" && (
          <InspectorSection title="Dimensions">
            <DimensionControls object={object} unit={unit} onEdit={edit} />
          </InspectorSection>
        )}
        {hasOptions(object) && (
          <InspectorSection title="Components">
            <OptionControls object={object} unit={unit} onEdit={edit} />
          </InspectorSection>
        )}
        {source.type === "template" && (
          <InspectorSection title="Materials">
            <MaterialControls object={object} onEdit={edit} advanced={advanced} library={library} />
          </InspectorSection>
        )}
        {source.type === "model" && <ModelSection object={object} />}
        {source.type === "group" && (
          <div className="border-b border-line px-4 py-3">
            <Button
              onClick={() => {
                let released: string[] = [];
                actions.edit("Ungroup", (doc) => void (released = ungroup(doc, object.id)));
                actions.select(released);
              }}
            >
              <Ungroup />
              Ungroup
            </Button>
          </div>
        )}
        {advanced && (
          <InspectorSection title="Transform">
            <TransformFields
              transform={object.transform}
              onChange={(field, recipe) => edit({ label: `Change ${field}`, key: `transform:${field}`, kind: "dimension" }, (target) => recipe(target.transform))}
            />
          </InspectorSection>
        )}
      </fieldset>
      <ObjectActions ids={[object.id]} />
    </>
  );
}

function PartInspector({ object, partKey }: { object: SceneObject; partKey: string }) {
  const advanced = useEditor((state) => state.mode === "advanced");
  const imported = useEditor((state) => state.importedParts[object.id]?.find((part) => part.key === partKey));
  const locked = useEditor((state) => isLocked(state.document, object.id));
  const actions = useEditorActions();
  const library = useMaterialLibrary();
  const edit = useObjectEdit(object.id);
  const [open, setOpen] = useState(true);
  const part = templateParts(object).find((item) => item.key === partKey);
  const override = object.parts[partKey];
  const slot = part?.meshes[0]?.slot;
  const inherited = object.source.type === "template" && slot ? object.source.slots[slot] : imported?.spec;
  const spec = override?.material ?? inherited;
  const patch = (label: string, value: Parameters<typeof updatePart>[2], key = label) => edit({ label, key: `part:${partKey}:${key}`, kind: "material" }, (target) => updatePart(target, partKey, value));

  return (
    <>
      <InspectorHeader title={override?.name ?? part?.name ?? imported?.name ?? "Component"} subtitle={`Component of ${object.name}`}>
        <button type="button" className="mt-2.5 text-xs text-ink-2 underline-offset-2 hover:underline" onClick={() => actions.select([object.id])}>
          Select {object.name}
        </button>
      </InspectorHeader>
      <fieldset disabled={locked} className="contents">
        <InspectorSection title="Component">
          <PropertyRow label="Visible">
            <Switch aria-label="Visible" checked={!override?.hidden} onCheckedChange={(visible) => patch(visible ? "Show component" : "Hide component", { hidden: visible ? undefined : true })} />
          </PropertyRow>
        </InspectorSection>
        {spec && (
          <InspectorSection title="Material">
            <MaterialField
              label={override?.material ? "Own material" : object.source.type === "template" ? "From the product" : "From the file"}
              spec={spec}
              categories={[...MATERIAL_CATEGORIES]}
              open={open}
              onOpenChange={setOpen}
              advanced={advanced}
              library={library}
              onChange={(material: MaterialSpec, change) => patch("Component material", { material }, `material:${change}`)}
              onReset={override?.material ? () => patch("Reset material", { material: undefined }) : undefined}
            />
          </InspectorSection>
        )}
        {advanced && (
          <InspectorSection
            title="Transform"
            action={
              override?.transform && (
                <Button variant="ghost" size="sm" onClick={() => patch("Reset position", { transform: undefined })}>
                  Reset
                </Button>
              )
            }
          >
            <TransformFields
              transform={override?.transform ?? identity()}
              onChange={(field, recipe) => {
                const transform = structuredClone(override?.transform ?? identity());
                recipe(transform);
                patch(`Change ${field}`, { transform }, `transform:${field}`);
              }}
            />
          </InspectorSection>
        )}
      </fieldset>
    </>
  );
}

const AXES = ["X", "Y", "Z"] as const;

function TransformFields({ transform, onChange }: { transform: Transform; onChange: (field: "position" | "rotation" | "scale", recipe: (transform: Transform) => void) => void }) {
  const { unit } = useEditorContext();
  const row = (field: "position" | "rotation" | "scale", label: string, render: (axis: 0 | 1 | 2, name: string) => ReactNode) => (
    <div>
      <p className="mb-1.5 text-ink-2">{label}</p>
      <div className="grid grid-cols-3 gap-1.5">
        {([0, 1, 2] as const).map((axis) => (
          <label key={axis} className="relative">
            <span aria-hidden className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-xs text-ink-3">
              {AXES[axis]}
            </span>
            {render(axis, `${label} ${AXES[axis]}`)}
          </label>
        ))}
      </div>
    </div>
  );
  return (
    <div className="grid gap-3">
      {row("position", "Position", (axis, name) => (
        <LengthInput label={name} mm={transform.position[axis]} unit={unit} onChange={(mm) => onChange("position", (t) => void (t.position[axis] = mm))} className="pl-5 text-xs" />
      ))}
      {row("rotation", "Rotation", (axis, name) => (
        <NumberInput label={name} value={transform.rotation[axis]} min={-360} max={360} step={1} decimals={1} suffix="°" onChange={(value) => onChange("rotation", (t) => void (t.rotation[axis] = value))} className="pl-5 text-xs" />
      ))}
      {row("scale", "Scale", (axis, name) => (
        <NumberInput label={name} value={transform.scale[axis]} min={0.001} max={1000} step={0.05} decimals={3} onChange={(value) => onChange("scale", (t) => void (t.scale[axis] = value))} className="pl-5 text-xs" />
      ))}
    </div>
  );
}

function ModelSection({ object }: { object: SceneObject }) {
  const { models, openDialog } = useEditorContext();
  const actions = useEditorActions();
  const failed = useEditor((state) => state.modelErrors[object.id]);
  if (object.source.type !== "model") return null;
  const { source } = object;
  const model = models.find((item) => item.id === source.modelId);
  const index = model?.versions.findIndex((version) => version.id === source.versionId) ?? -1;
  const version = model?.versions[index];
  const latest = model?.versions[0];

  const pickFile = () => {
    const input = window.document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = ".glb,.gltf,.obj,.fbx,.bin,.mtl,.png,.jpg,.jpeg,.webp";
    input.onchange = () => input.files?.length && openDialog({ type: "import", files: [...input.files], replaceId: object.id });
    input.click();
  };

  return (
    <InspectorSection title="Model file">
      {failed && <Notice tone="danger">{failed}</Notice>}
      {version && (
        <PropertyRow label="Version">
          <span>
            {version.number}
            {index === 0 && <span className="text-ink-3"> (latest)</span>}
          </span>
        </PropertyRow>
      )}
      {version && version.stats.triangles > 0 && (
        <PropertyRow label="Geometry">
          <span className="truncate">{formatNumber(version.stats.triangles)} triangles</span>
        </PropertyRow>
      )}
      {latest && index > 0 && (
        <Notice
          tone="accent"
          action={
            <Button
              size="sm"
              onClick={() =>
                actions.edit("Update model version", (doc) => {
                  const target = findObject(doc, object.id);
                  if (target) replaceSource(target, { type: "model", modelId: model!.id, versionId: latest.id, assetId: latest.assetId, size: latest.stats.size });
                })
              }
            >
              Update
            </Button>
          }
        >
          Version {latest.number} is available.
        </Notice>
      )}
      <div className="flex gap-2">
        <Button className="flex-1" onClick={pickFile}>
          <RefreshCw />
          Replace
        </Button>
        <Button className="flex-1" disabled={!version} onClick={() => openDialog({ type: "optimize", objectId: object.id })}>
          <Gauge />
          Optimise
        </Button>
      </div>
      <p className="text-xs text-ink-3">Click a component in the view or the object list to change its material.</p>
    </InspectorSection>
  );
}

function MultiInspector({ ids }: { ids: string[] }) {
  return (
    <>
      <InspectorHeader title={pluralize(ids.length, "object")} subtitle="Move, rotate or scale them together" />
      <ObjectActions ids={ids} />
    </>
  );
}

function ObjectActions({ ids }: { ids: string[] }) {
  const actions = useEditorActions();
  return (
    <div className="flex flex-wrap gap-2 px-4 py-4">
      <Button
        size="sm"
        onClick={() => {
          let copies: string[] = [];
          actions.edit("Duplicate", (doc) => void (copies = duplicateObjects(doc, ids, 300)));
          actions.select(copies);
        }}
      >
        <Copy />
        Duplicate
      </Button>
      <Button
        size="sm"
        onClick={() => {
          let group: string | null = null;
          actions.edit("Group", (doc) => void (group = groupObjects(doc, ids)));
          if (group) actions.select([group]);
        }}
      >
        {ids.length > 1 ? <Group /> : <FolderInput />}
        Group
      </Button>
      <Button size="sm" className="text-danger" onClick={() => actions.edit("Delete", (doc) => removeObjects(doc, ids))}>
        <Trash2 />
        Delete
      </Button>
    </div>
  );
}
