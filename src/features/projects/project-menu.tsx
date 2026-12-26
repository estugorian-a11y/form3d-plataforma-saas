"use client";

import { Archive, ArchiveRestore, Copy, Ellipsis, FolderOpen, Link2, Pencil, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/field";
import { ConfirmDialog, Menu, MenuItem, MenuSeparator, Modal } from "@/components/ui/overlay";
import { onSubmit, runAction, useAction } from "@/hooks/use-action";
import type { ProjectSummary } from "@/server/services/projects";
import { useWorkspace } from "../shell/app-shell";
import { ShareDialog } from "../share/share-dialog";
import { AccessDialog } from "./access-dialog";
import { deleteProject, duplicateProject, setProjectArchived, updateProject } from "./actions";
import { STATUS } from "./status";

export function ProjectMenu({ project, className }: { project: ProjectSummary; className?: string }) {
  const { can, userId } = useWorkspace();
  const [dialog, setDialog] = useState<"edit" | "share" | "access" | "delete" | null>(null);
  const editable = can("project:edit");
  const owns = project.owner?.id === userId;
  const target = { projectId: project.id };

  return (
    <>
      <Menu
        trigger={
          <IconButton label={`Actions for ${project.name}`} size="icon-sm" className={className}>
            <Ellipsis />
          </IconButton>
        }
      >
        {!project.archivedAt && (
          <MenuItem asChild>
            <Link href={`/editor/${project.id}`}>
              <FolderOpen />
              Open
            </Link>
          </MenuItem>
        )}
        {editable && (
          <>
            <MenuItem icon={<Pencil />} onSelect={() => setDialog("edit")}>
              Rename and edit details
            </MenuItem>
            <MenuItem icon={<Copy />} onSelect={() => void runAction(duplicateProject(target), "Project duplicated")}>
              Duplicate
            </MenuItem>
            {!project.archivedAt && (
              <MenuItem icon={<Link2 />} onSelect={() => setDialog("share")}>
                Share
              </MenuItem>
            )}
            {(owns || can("project:read-all")) && (
              <MenuItem icon={<Users />} onSelect={() => setDialog("access")}>
                Manage access
              </MenuItem>
            )}
            <MenuSeparator />
            <MenuItem
              icon={project.archivedAt ? <ArchiveRestore /> : <Archive />}
              onSelect={() => void runAction(setProjectArchived({ ...target, archived: !project.archivedAt }), project.archivedAt ? "Project restored" : "Project archived")}
            >
              {project.archivedAt ? "Restore" : "Archive"}
            </MenuItem>
            {(owns || can("project:delete-any")) && (
              <MenuItem icon={<Trash2 />} destructive onSelect={() => setDialog("delete")}>
                Delete
              </MenuItem>
            )}
          </>
        )}
      </Menu>
      {dialog === "edit" && <EditProjectDialog project={project} onClose={() => setDialog(null)} />}
      {dialog === "share" && <ShareDialog project={project} published={project.status === "PUBLISHED"} onClose={() => setDialog(null)} />}
      {dialog === "access" && <AccessDialog project={project} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={`Delete ${project.name}?`}
        description="Its versions, configurations, links and analytics are deleted too. This cannot be undone. Archive it instead to keep them."
        confirmLabel="Delete project"
        destructive
        onConfirm={async () => Boolean(await runAction(deleteProject(target), "Project deleted"))}
      />
    </>
  );
}

function EditProjectDialog({ project, onClose }: { project: ProjectSummary; onClose: () => void }) {
  const { run, pending, error } = useAction(updateProject);
  const published = project.status === "PUBLISHED";
  const submit = async (form: FormData) => {
    const status = form.get("status") as "DRAFT" | "IN_PROGRESS" | "READY" | null;
    const saved = await run({ projectId: project.id, name: String(form.get("name")), description: String(form.get("description")), ...(status && !published ? { status } : {}) });
    if (saved) onClose();
  };
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title="Project details"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="edit-project" variant="primary" pending={pending}>
            Save
          </Button>
        </>
      }
    >
      <form id="edit-project" onSubmit={onSubmit(submit)} className="grid gap-4">
        <FormError>{error && !error.fields?.name ? error.message : null}</FormError>
        <Field label="Name" error={error?.fields?.name}>
          {(control) => <Input {...control} name="name" defaultValue={project.name} maxLength={120} required autoFocus />}
        </Field>
        <Field label="Description">{(control) => <Textarea {...control} name="description" defaultValue={project.description} maxLength={1000} />}</Field>
        <Field label="Status" hint={published ? "Unpublish the project from the editor to change its status." : undefined}>
          {(control) => (
            <Select {...control} name="status" defaultValue={project.status} disabled={published}>
              {(["DRAFT", "IN_PROGRESS", "READY", ...(published ? (["PUBLISHED"] as const) : [])] as const).map((status) => (
                <option key={status} value={status}>
                  {STATUS[status].label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </form>
    </Modal>
  );
}
