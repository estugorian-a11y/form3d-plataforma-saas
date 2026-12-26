"use client";

import { Box, Download, Image as ImageIcon, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { EmptyState } from "@/components/ui/feedback";
import { SearchInput } from "@/components/ui/field";
import { ConfirmDialog } from "@/components/ui/overlay";
import { toast } from "@/components/ui/toast";
import { runAction } from "@/hooks/use-action";
import type { listAssets } from "@/server/services/assets";
import { formatBytes, formatDate } from "@/utils/format";
import { Thumbnail } from "../projects/thumbnail";
import { useWorkspace } from "../shell/app-shell";
import { deleteTexture } from "./actions";
import { UploadError, uploadTexture } from "./upload";

type Asset = Awaited<ReturnType<typeof listAssets>>[number];

export function AssetBrowser({ assets }: { assets: Asset[] }) {
  const { workspace, can } = useWorkspace();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<"ALL" | "MODEL" | "TEXTURE">("ALL");
  const [search, setSearch] = useState("");
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<Asset | null>(null);
  const query = search.trim().toLowerCase();
  const visible = assets.filter((asset) => (kind === "ALL" || asset.kind === kind) && (!query || asset.name.toLowerCase().includes(query)));

  const upload = async (files: File[]) => {
    setUploading(true);
    for (const file of files) {
      try {
        await uploadTexture(workspace.id, file);
      } catch (error) {
        toast.error(`${file.name}: ${error instanceof UploadError ? error.message : "The upload did not finish."}`);
      }
    }
    setUploading(false);
    router.refresh();
  };
  const uploadButton = can("library:write") && (
    <Button variant="primary" pending={uploading} onClick={() => input.current?.click()}>
      {!uploading && <Upload />}
      Upload images
    </Button>
  );

  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length) void upload(files);
        }}
      />
      {assets.length === 0 ? (
        <EmptyState icon={<ImageIcon />} title="No files yet" action={uploadButton}>
          Texture and normal map images you upload here or in the editor are kept in one place, along with your model files.
        </EmptyState>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <SearchInput label="Search files" value={search} onChange={(event) => setSearch(event.target.value)} className="w-full sm:w-64" />
            <Segmented
              label="Type"
              value={kind}
              onChange={setKind}
              options={[
                { value: "ALL", label: "All" },
                { value: "TEXTURE", label: "Images" },
                { value: "MODEL", label: "Models" },
              ]}
            />
            <div className="ml-auto">{uploadButton}</div>
          </div>
          {visible.length === 0 ? (
            <EmptyState title="No files match">Try another name or type.</EmptyState>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {visible.map((asset) => {
                const version = asset.modelVersions[0];
                return (
                  <li key={asset.id} className="flex items-center gap-3.5 py-2.5">
                    {asset.kind === "TEXTURE" ? (
                      <Thumbnail assetId={asset.id} className="size-10 shrink-0 rounded-md" />
                    ) : (
                      <span className="grid size-10 shrink-0 place-items-center rounded-md bg-sunken text-ink-3">
                        <Box className="size-4.5" aria-hidden />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{asset.name}</p>
                      <p className="truncate text-xs text-ink-3">{version ? `${version.model.name}, version ${version.number}` : "Image"}</p>
                    </div>
                    <span className="hidden w-20 text-right text-ink-2 sm:block">{formatBytes(asset.size)}</span>
                    <span className="hidden w-24 text-right text-ink-2 sm:block">{formatDate(asset.createdAt)}</span>
                    <a href={`/api/files/${asset.id}?download`} download aria-label={`Download ${asset.name}`} className="grid size-8 place-items-center rounded-md text-ink-2 hover:bg-sunken">
                      <Download className="size-4" />
                    </a>
                    {can("library:write") && (
                      <IconButton label={asset.kind === "MODEL" ? "Model files are deleted from Models" : `Delete ${asset.name}`} disabled={asset.kind === "MODEL"} onClick={() => setDeleting(asset)}>
                        <Trash2 />
                      </IconButton>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "file"}?`}
        description="This cannot be undone. Files used in a project cannot be deleted."
        confirmLabel="Delete file"
        destructive
        onConfirm={async () => Boolean(deleting && (await runAction(deleteTexture({ workspaceId: workspace.id, id: deleting.id }), "File deleted")))}
      />
    </>
  );
}
