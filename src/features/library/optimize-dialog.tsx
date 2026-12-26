"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { FormError, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/overlay";
import { call } from "@/hooks/use-action";
import type { LibraryModel } from "@/server/services/library";
import { formatBytes, formatNumber } from "@/utils/format";
import { PropertyRow } from "../configurator/property";
import { addModelVersion } from "./actions";
import { optimizeGlb, statsAfter, type OptimizeOptions } from "./optimize";
import { ModelFileError } from "./read-model-error";
import { uploadAsset, UploadError } from "./upload";

/** Shrinks a model file. The result becomes a new version, so the original stays available. */
export function OptimizeDialog({ model, versionId, workspaceId, onClose, onOptimized }: { model: LibraryModel; versionId: string; workspaceId: string; onClose: () => void; onOptimized: (model: LibraryModel) => void }) {
  const version = model.versions.find((item) => item.id === versionId)!;
  const [options, setOptions] = useState<OptimizeOptions>({ detail: 1, textureSize: 2048 });
  const [result, setResult] = useState<{ glb: Uint8Array; triangles: number } | null>(null);
  const [step, setStep] = useState<"idle" | "working" | "saving">("idle");
  const [error, setError] = useState<string | null>(null);
  const change = (patch: Partial<OptimizeOptions>) => {
    setOptions({ ...options, ...patch });
    setResult(null);
  };

  const run = async () => {
    setError(null);
    setStep("working");
    try {
      const response = await fetch(`/api/files/${version.assetId}`);
      if (!response.ok) throw new ModelFileError("Unable to load this model.");
      setResult(await optimizeGlb(new Uint8Array(await response.arrayBuffer()), options));
    } catch (reason) {
      console.error("Optimisation failed", reason);
      setError(reason instanceof ModelFileError ? reason.message : "Unable to optimise this model.");
    }
    setStep("idle");
  };
  const save = async () => {
    if (!result) return;
    setError(null);
    setStep("saving");
    try {
      const blob = new Blob([result.glb as BlobPart], { type: "model/gltf-binary" });
      const assetId = await uploadAsset(workspaceId, { kind: "MODEL", name: `${model.name}.glb`, mimeType: blob.type, blob });
      const saved = await call(addModelVersion({ workspaceId, id: model.id, assetId, note: `Optimised from version ${version.number}`, stats: statsAfter(version.stats, result.triangles) }));
      if (!saved.ok) throw new UploadError(saved.error.message);
      onOptimized(saved.data);
    } catch (reason) {
      setError(reason instanceof UploadError ? reason.message : "Unable to save the result.");
      setStep("idle");
    }
  };

  const saving = result ? 1 - result.glb.byteLength / version.bytes : 0;
  return (
    <Modal
      open
      onOpenChange={(open) => !open && step === "idle" && onClose()}
      title={`Optimise ${model.name}`}
      description="Makes the file smaller so it opens faster. The current version is kept."
      footer={
        <>
          <Button onClick={onClose} disabled={step !== "idle"}>
            Cancel
          </Button>
          {result ? (
            <Button variant="primary" pending={step === "saving"} disabled={saving <= 0} onClick={save}>
              Use this version
            </Button>
          ) : (
            <Button variant="primary" pending={step === "working"} onClick={run}>
              Optimise
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-4">
        <FormError>{error}</FormError>
        <div className="grid gap-1.5">
          <span className="text-ink-2">Geometry</span>
          <Segmented
            label="Geometry"
            value={String(options.detail)}
            onChange={(value) => change({ detail: Number(value) as OptimizeOptions["detail"] })}
            options={[
              { value: "1", label: "Keep all" },
              { value: "0.5", label: "Lighter" },
              { value: "0.25", label: "Lightest" },
            ]}
          />
        </div>
        <PropertyRow label="Largest texture">
          <Select aria-label="Largest texture" value={options.textureSize} onChange={(event) => change({ textureSize: Number(event.target.value) as OptimizeOptions["textureSize"] })}>
            {[4096, 2048, 1024, 512].map((size) => (
              <option key={size} value={size}>
                {size} px
              </option>
            ))}
          </Select>
        </PropertyRow>
        <table className="w-full border-t border-line text-left">
          <thead className="text-xs text-ink-3">
            <tr className="[&_th]:py-2 [&_th]:font-normal">
              <th />
              <th>Now</th>
              <th>After</th>
            </tr>
          </thead>
          <tbody className="[&_td]:py-1.5 [&_th]:py-1.5 [&_th]:font-normal [&_th]:text-ink-2">
            <tr>
              <th scope="row">File size</th>
              <td>{formatBytes(version.bytes)}</td>
              <td className="font-medium">{result ? formatBytes(result.glb.byteLength) : "–"}</td>
            </tr>
            <tr>
              <th scope="row">Triangles</th>
              <td>{formatNumber(version.stats.triangles)}</td>
              <td className="font-medium">{result ? formatNumber(result.triangles) : "–"}</td>
            </tr>
          </tbody>
        </table>
        {result && (
          <p role="status" className={saving > 0 ? "text-success" : "text-ink-2"}>
            {saving > 0 ? `${Math.round(saving * 100)}% smaller.` : "This file is already as small as these settings make it."}
          </p>
        )}
      </div>
    </Modal>
  );
}
