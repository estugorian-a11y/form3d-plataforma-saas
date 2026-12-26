"use client";

import { Box, Download, Ellipsis, FolderPlus, History, Pencil, Trash2, Upload } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useDeferredValue, useRef, useState, type DragEvent } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Badge, EmptyState } from "@/components/ui/feedback";
import { Field, FormError, Input, SearchInput } from "@/components/ui/field";
import { ConfirmDialog, Menu, MenuItem, MenuSeparator, Modal } from "@/components/ui/overlay";
import { onSubmit, runAction, useAction } from "@/hooks/use-action";
import type { LibraryModel } from "@/server/services/library";
import { cn } from "@/utils/cn";
import { formatBytes, formatDate, formatNumber, pluralize } from "@/utils/format";
import { createProjectFromModel } from "../projects/actions";
import { Thumbnail } from "../projects/thumbnail";
import { formatLength, type LengthUnit } from "../scene/units";
import { useWorkspace } from "../shell/app-shell";
import { ACCEPT_MODELS } from "./accept";
import { deleteModel, renameModel } from "./actions";

const ImportDialog = dynamic(() => import("./import-dialog").then((m) => m.ImportDialog), { ssr: false });

export function ModelLibrary({ models, unit, openPicker }: { models: LibraryModel[]; unit: LengthUnit; openPicker: boolean }) {
  const { workspace, can } = useWorkspace();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState<{ files: File[]; target?: { id: string; name: string } } | null>(null);
  const [target, setTarget] = useState<{ id: string; name: string } | undefined>();
  const [search, setSearch] = useState("");
  const [dropping, setDropping] = useState(false);
  const query = useDeferredValue(search.trim().toLowerCase());
  const writable = can("library:write");
  const visible = models.filter((model) => !query || model.name.toLowerCase().includes(query));

  const browse = (next?: { id: string; name: string }) => {
    setTarget(next);
    input.current?.click();
  };
  const drop = writable && {
    onDragOver: (event: DragEvent) => {
      if (!event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      setDropping(true);
    },
    onDragLeave: (event: DragEvent) => !event.currentTarget.contains(event.relatedTarget as Node | null) && setDropping(false),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setDropping(false);
      if (event.dataTransfer.files.length) setImporting({ files: [...event.dataTransfer.files] });
    },
  };

  return (
    <div {...drop} className={cn("min-h-96 rounded-xl transition-shadow", dropping && "ring-2 ring-mark ring-offset-8 ring-offset-surface")}>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT_MODELS}
        className="hidden"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length) setImporting({ files, target });
        }}
      />
      {models.length === 0 ? (
        <div className={cn("rounded-xl border border-dashed border-line-strong", openPicker && "border-mark")}>
          <EmptyState
            icon={<Box />}
            title="Upload your first model"
            action={
              writable && (
                <Button variant="primary" onClick={() => browse()} autoFocus={openPicker}>
                  <Upload />
                  Choose files
                </Button>
              )
            }
          >
            GLB, glTF, OBJ and FBX. Drop files anywhere on this page. For glTF and OBJ, include the textures and other files they use.
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-center gap-2">
            <SearchInput label="Search models" value={search} onChange={(event) => setSearch(event.target.value)} className="w-full sm:w-64" />
            {writable && (
              <Button variant="primary" className="ml-auto" onClick={() => browse()} autoFocus={openPicker}>
                <Upload />
                Upload model
              </Button>
            )}
          </div>
          {visible.length ? (
            <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {visible.map((model) => (
                <ModelCard key={model.id} model={model} unit={unit} onNewVersion={() => browse({ id: model.id, name: model.name })} />
              ))}
            </div>
          ) : (
            <EmptyState title="No models match">Try another name.</EmptyState>
          )}
        </>
      )}
      {importing && (
        <ImportDialog
          files={importing.files}
          target={importing.target}
          workspaceId={workspace.id}
          unit={unit}
          onClose={() => setImporting(null)}
          onImported={() => {
            setImporting(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function ModelCard({ model, unit, onNewVersion }: { model: LibraryModel; unit: LengthUnit; onNewVersion: () => void }) {
  const { workspace, can } = useWorkspace();
  const router = useRouter();
  const [dialog, setDialog] = useState<"rename" | "delete" | "versions" | null>(null);
  const latest = model.versions[0];
  const use = async () => {
    const result = await runAction(createProjectFromModel({ workspaceId: workspace.id, modelId: model.id }));
    if (result) router.push(`/editor/${result.data.id}`);
  };
  return (
    <article>
      <Thumbnail assetId={model.thumbnailAssetId} className="aspect-4/3 rounded-lg" />
      <div className="mt-2.5 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 font-semibold">
            <span className="truncate">{model.name}</span>
            {model.source === "GENERATED" && <Badge>Generated</Badge>}
          </h3>
          {latest && (
            <p className="mt-0.5 text-xs text-ink-3">
              {latest.stats.size.map((mm) => formatLength(mm, unit)).join(" × ")}
              <span className="block">
                {formatBytes(latest.bytes)}, {formatNumber(latest.stats.triangles)} triangles
              </span>
            </p>
          )}
        </div>
        <Menu
          trigger={
            <IconButton label={`Actions for ${model.name}`} size="icon-sm" className="-mr-1">
              <Ellipsis />
            </IconButton>
          }
        >
          {can("project:create") && (
            <MenuItem icon={<FolderPlus />} onSelect={() => void use()}>
              New project with this model
            </MenuItem>
          )}
          <MenuItem icon={<History />} onSelect={() => setDialog("versions")}>
            Versions
          </MenuItem>
          {latest && (
            <MenuItem asChild>
              <a href={`/api/files/${latest.assetId}?download`} download>
                <Download />
                Download GLB
              </a>
            </MenuItem>
          )}
          {can("library:write") && (
            <>
              <MenuSeparator />
              <MenuItem icon={<Upload />} onSelect={onNewVersion}>
                Upload new version
              </MenuItem>
              <MenuItem icon={<Pencil />} onSelect={() => setDialog("rename")}>
                Rename
              </MenuItem>
              <MenuItem icon={<Trash2 />} destructive onSelect={() => setDialog("delete")}>
                Delete
              </MenuItem>
            </>
          )}
        </Menu>
      </div>
      {dialog === "rename" && <RenameDialog model={model} onClose={() => setDialog(null)} />}
      {dialog === "versions" && (
        <Modal open onOpenChange={(open) => !open && setDialog(null)} title={`Versions of ${model.name}`} description="Projects keep the version they use until someone updates them.">
          <ol className="divide-y divide-line">
            {model.versions.map((version, i) => (
              <li key={version.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    Version {version.number}
                    {i === 0 && <span className="font-normal text-ink-3"> (latest)</span>}
                  </p>
                  <p className="text-xs text-ink-3">
                    {formatDate(version.createdAt)}, {formatBytes(version.bytes)}, {formatNumber(version.stats.triangles)} triangles
                  </p>
                  {version.note && <p className="mt-0.5 text-ink-2">{version.note}</p>}
                </div>
                <a href={`/api/files/${version.assetId}?download`} download aria-label={`Download version ${version.number}`} className="grid size-8 place-items-center rounded-md hover:bg-sunken">
                  <Download className="size-4" />
                </a>
              </li>
            ))}
          </ol>
        </Modal>
      )}
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={`Delete ${model.name}?`}
        description={model.projects ? `It is used in ${pluralize(model.projects, "project")}. Remove it there first.` : `${pluralize(model.versions.length, "version")} will be deleted. This cannot be undone.`}
        confirmLabel="Delete model"
        destructive
        disabled={model.projects > 0}
        onConfirm={async () => Boolean(await runAction(deleteModel({ workspaceId: workspace.id, id: model.id }), "Model deleted"))}
      />
    </article>
  );
}

function RenameDialog({ model, onClose }: { model: LibraryModel; onClose: () => void }) {
  const { workspace } = useWorkspace();
  const { run, pending, error } = useAction(renameModel);
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title="Rename model"
      footer={
        <Button type="submit" form="rename-model" variant="primary" pending={pending}>
          Save
        </Button>
      }
    >
      <form id="rename-model" onSubmit={onSubmit(async (form) => (await run({ workspaceId: workspace.id, id: model.id, name: String(form.get("name")) })) && onClose())}>
        <FormError>{error && !error.fields ? error.message : null}</FormError>
        <Field label="Name" error={error?.fields?.name}>
          {(control) => <Input {...control} name="name" defaultValue={model.name} maxLength={120} autoFocus required />}
        </Field>
      </form>
    </Modal>
  );
}
