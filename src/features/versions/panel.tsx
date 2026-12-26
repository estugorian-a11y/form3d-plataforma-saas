"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { ConfirmDialog } from "@/components/ui/overlay";
import { call, runAction } from "@/hooks/use-action";
import type { VersionSummary } from "@/server/services/projects";
import { formatDate } from "@/utils/format";
import { listVersions, restoreVersion } from "../projects/actions";
import { useEditorActions, useEditorContext } from "../editor/context";

export function VersionsPanel() {
  const { project, editable, autosave, flush, saveVersion } = useEditorContext();
  const actions = useEditorActions();
  const [versions, setVersions] = useState<VersionSummary[] | "failed" | null>(null);
  const [restoring, setRestoring] = useState<VersionSummary | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(() => call(listVersions({ projectId: project.id })).then((result) => (result.ok ? result.data : ("failed" as const))), [project.id]);
  useEffect(() => {
    let active = true;
    void refresh().then((result) => active && setVersions(result));
    return () => {
      active = false;
    };
  }, [refresh]);

  const restore = async (version: VersionSummary) => {
    if (!(await flush())) return false;
    const result = await runAction(restoreVersion({ projectId: project.id, versionId: version.id }), `Version ${version.number} restored`);
    if (!result) return false;
    actions.replaceDocument(`Restore version ${version.number}`, result.data.document);
    // The server already has this state, so autosave must not send it again.
    autosave.adopt(result.data.document, result.data.revision);
    setVersions(await refresh());
  };

  if (versions === "failed") return <ErrorState title="Unable to load versions." onRetry={() => void refresh().then(setVersions)} />;
  return (
    <div className="p-3">
      {editable && (
        <Button
          className="mb-3 w-full"
          variant="primary"
          pending={saving}
          onClick={async () => {
            setSaving(true);
            await saveVersion();
            setVersions(await refresh());
            setSaving(false);
          }}
        >
          Save a version
        </Button>
      )}
      {!versions ? (
        <div role="status" aria-label="Loading versions" className="grid gap-2">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : versions.length === 0 ? (
        <EmptyState title="No versions yet" className="px-3 py-10">
          Your work is saved as you go. Save a version to mark a point you can return to.
        </EmptyState>
      ) : (
        <ol className="relative ml-1.5 border-l border-line">
          {versions.map((version, i) => {
            const open = expanded === version.id;
            const shown = open ? version.changes : version.changes.slice(0, 3);
            return (
              <li key={version.id} className="group relative pb-5 pl-4">
                <span aria-hidden className="absolute top-1.5 -left-[4.5px] size-2 rounded-full border border-line-strong bg-surface" />
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                      Version {version.number}
                      {version.published && <Badge tone="success">Published</Badge>}
                    </p>
                    <p className="text-xs text-ink-3" suppressHydrationWarning>
                      {version.author}, {formatDate(version.createdAt)} {new Date(version.createdAt).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" })}
                    </p>
                  </div>
                  {editable && i > 0 && (
                    <Button size="sm" onClick={() => setRestoring(version)}>
                      Restore
                    </Button>
                  )}
                </div>
                {version.label && <p className="mt-1">{version.label}</p>}
                {shown.length > 0 && (
                  <ul className="mt-1.5 grid gap-0.5 text-xs text-ink-2">
                    {shown.map((change, n) => (
                      <li key={n}>{change}</li>
                    ))}
                  </ul>
                )}
                {version.changes.length > 3 && (
                  <button type="button" className="mt-1 text-xs text-ink-3 underline-offset-2 hover:underline" onClick={() => setExpanded(open ? null : version.id)}>
                    {open ? "Show less" : `${version.changes.length - 3} more changes`}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <ConfirmDialog
        open={restoring !== null}
        onOpenChange={(open) => !open && setRestoring(null)}
        title={`Restore version ${restoring?.number ?? ""}?`}
        description="Your current design is saved as a version first, so you can come back to it."
        confirmLabel="Restore"
        onConfirm={() => (restoring ? restore(restoring) : false)}
      />
    </div>
  );
}
