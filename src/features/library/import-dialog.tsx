"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState, Notice, Skeleton } from "@/components/ui/feedback";
import { Field, FormError, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/overlay";
import { call } from "@/hooks/use-action";
import type { LibraryModel, ModelStats } from "@/server/services/library";
import { formatBytes, formatNumber, pluralize } from "@/utils/format";
import { formatLength, type LengthUnit } from "../scene/units";
import { addModelVersion, createModel } from "./actions";
import { scaleGlb } from "./glb";
import { renderModelThumbnail } from "./model-thumbnail";
import { readModelFiles, type ReadModel } from "./read-model";
import { ModelFileError } from "./read-model-error";
import { putThumbnail, uploadAsset, UploadError } from "./upload";

const UNIT_IN_METRES = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254 } as const;
type FileUnit = keyof typeof UNIT_IN_METRES;

/** Reads, checks and stores a model. With `target`, the file becomes a new version of that model. */
export function ImportDialog({ files, workspaceId, unit, target, onClose, onImported }: { files: File[]; workspaceId: string; unit: LengthUnit; target?: { id: string; name: string }; onClose: () => void; onImported: (model: LibraryModel) => void }) {
  const [read, setRead] = useState<ReadModel | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [fileUnit, setFileUnit] = useState<FileUnit>("m");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    readModelFiles(files).then(
      (result) => {
        if (!active) return;
        setRead(result);
        setName(result.name);
        setFileUnit(result.unit);
      },
      (reason: unknown) => active && setFailure(reason instanceof ModelFileError ? reason.message : "Unable to read this file."),
    );
    return () => {
      active = false;
    };
  }, [files]);

  const factor = UNIT_IN_METRES[fileUnit];
  const size = read?.model.size.map((mm) => mm * factor) as ModelStats["size"] | undefined;
  const heavy = read && (read.model.triangles > 500_000 || read.glb.byteLength > 25 * 1024 ** 2);

  const save = async () => {
    if (!read || !size) return;
    setError(null);
    setProgress(0);
    try {
      const glb = scaleGlb(read.glb, factor);
      const blob = new Blob([glb as BlobPart], { type: "model/gltf-binary" });
      const assetId = await uploadAsset(workspaceId, { kind: "MODEL", name: `${name.trim() || read.name}.glb`, mimeType: blob.type, blob }, setProgress);
      const stats: ModelStats = { size: size.map((v) => Math.round(v * 100) / 100) as ModelStats["size"], triangles: read.model.triangles, parts: read.model.parts.length };
      const result = await call(
        target ? addModelVersion({ workspaceId, id: target.id, assetId, note, stats }) : createModel({ workspaceId, name: name.trim() || read.name, assetId, originalFormat: read.format, stats }),
      );
      if (!result.ok) throw new UploadError(result.error.message);
      const image = await renderModelThumbnail(read.model);
      const thumbnailAssetId = image && (await putThumbnail(`/api/models/${result.data.id}/thumbnail`, image));
      onImported({ ...result.data, thumbnailAssetId: thumbnailAssetId ?? result.data.thumbnailAssetId });
    } catch (reason) {
      setError(reason instanceof UploadError ? reason.message : "Unable to save this model.");
      setProgress(null);
    }
  };

  const busy = progress !== null;
  return (
    <Modal
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      title={target ? `New version of ${target.name}` : "Add model"}
      footer={
        read && (
          <>
            <Button onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button variant="primary" pending={busy} onClick={save}>
              {busy ? (progress < 1 ? `Uploading ${Math.round(progress * 100)}%` : "Checking…") : target ? "Add version" : "Add model"}
            </Button>
          </>
        )
      }
    >
      {failure ? (
        <ErrorState title="Unable to load this model." className="py-6">
          {failure}
        </ErrorState>
      ) : !read || !size ? (
        <div role="status" aria-label="Reading the file" className="grid gap-3">
          <Skeleton className="h-9" />
          <Skeleton className="h-9 w-2/3" />
          <p className="text-ink-3">Reading {files[0]?.name}…</p>
        </div>
      ) : (
        <div className="grid gap-4">
          <FormError>{error}</FormError>
          {target ? (
            <Field label="What changed" hint="Optional. Shown in the version list.">
              {(control) => <Input {...control} value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} autoFocus />}
            </Field>
          ) : (
            <Field label="Name">{(control) => <Input {...control} value={name} maxLength={120} onChange={(event) => setName(event.target.value)} autoFocus />}</Field>
          )}
          <Field label="Units in the file" hint={`At this scale it measures ${size.map((mm) => formatLength(mm, unit)).join(" × ")}. Change the unit if that is wrong.`}>
            {(control) => (
              <Select {...control} value={fileUnit} onChange={(event) => setFileUnit(event.target.value as FileUnit)}>
                <option value="m">Metres</option>
                <option value="cm">Centimetres</option>
                <option value="mm">Millimetres</option>
                <option value="in">Inches</option>
              </Select>
            )}
          </Field>
          <p className="text-xs text-ink-3">
            {read.format.toUpperCase()}, {formatBytes(read.glb.byteLength)}, {formatNumber(read.model.triangles)} triangles, {pluralize(read.model.parts.length, "component")}
          </p>
          {heavy && <Notice tone="warning">This is a heavy model for the web. After adding it, use Optimise in the inspector to reduce it.</Notice>}
        </div>
      )}
    </Modal>
  );
}
