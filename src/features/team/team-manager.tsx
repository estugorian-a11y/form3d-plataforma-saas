"use client";

import { Crown, Ellipsis, LogOut, Trash2, UserPlus } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button, IconButton } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy";
import { Badge, Notice } from "@/components/ui/feedback";
import { Field, FormError, Input, Select } from "@/components/ui/field";
import { ConfirmDialog, Menu, MenuItem, Modal } from "@/components/ui/overlay";
import { onSubmit, runAction, useAction } from "@/hooks/use-action";
import { assignableRoles, canManageRole, ROLE_INFO, ROLES, type Role } from "@/lib/permissions";
import type { Member } from "@/server/services/members";
import { formatDate, pluralize } from "@/utils/format";
import { useWorkspace } from "../shell/app-shell";
import { changeRole, inviteMember, leaveWorkspace, removeMember, revokeInvitation, transferOwnership } from "../workspace/actions";

interface Invitation {
  id: string;
  email: string;
  role: Role;
  expiresAt: Date;
}

type Pending = { type: "remove" | "transfer"; member: Member } | { type: "leave" } | null;

export function TeamManager({ members, invitations, seats, mailReady, inviting: initiallyInviting }: { members: Member[]; invitations: Invitation[]; seats: number; mailReady: boolean; inviting: boolean }) {
  const { workspace, role, userId, can } = useWorkspace();
  const [inviting, setInviting] = useState(initiallyInviting && can("members:manage"));
  const [confirm, setConfirm] = useState<Pending>(null);
  const target = { workspaceId: workspace.id };

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="text-ink-2">
          {pluralize(members.length, "member")}
          {seats !== Infinity && ` of ${seats} on your plan`}
        </p>
        {can("members:manage") && (
          <Button variant="primary" onClick={() => setInviting(true)}>
            <UserPlus />
            Invite
          </Button>
        )}
      </div>
      <ul className="divide-y divide-line border-y border-line">
        {members.map((member) => {
          const self = member.userId === userId;
          const manageable = !self && canManageRole(role, member.role);
          return (
            <li key={member.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-2 py-3">
              <Avatar name={member.name} className="size-9 text-xs" />
              <div className="min-w-0 flex-1 basis-44">
                <p className="truncate font-medium">
                  {member.name}
                  {self && <span className="font-normal text-ink-3"> (you)</span>}
                </p>
                <p className="truncate text-xs text-ink-3">{member.email}</p>
              </div>
              <span className="hidden w-28 text-xs text-ink-3 md:block">Since {formatDate(member.createdAt)}</span>
              {manageable ? (
                <Select
                  aria-label={`Role of ${member.name}`}
                  value={member.role}
                  onChange={(event) => void runAction(changeRole({ ...target, memberId: member.id, role: event.target.value as "EDITOR" }), "Role updated")}
                  className="w-28"
                >
                  {assignableRoles(role).map((option) => (
                    <option key={option} value={option}>
                      {ROLE_INFO[option].label}
                    </option>
                  ))}
                </Select>
              ) : (
                <span className="w-28 px-3 text-ink-2">{ROLE_INFO[member.role].label}</span>
              )}
              {manageable || (self && role !== "OWNER") ? (
                <Menu
                  trigger={
                    <IconButton label={`Actions for ${member.name}`} size="icon-sm">
                      <Ellipsis />
                    </IconButton>
                  }
                >
                  {role === "OWNER" && !self && (
                    <MenuItem icon={<Crown />} onSelect={() => setConfirm({ type: "transfer", member })}>
                      Make owner
                    </MenuItem>
                  )}
                  {self ? (
                    <MenuItem icon={<LogOut />} destructive onSelect={() => setConfirm({ type: "leave" })}>
                      Leave workspace
                    </MenuItem>
                  ) : (
                    <MenuItem icon={<Trash2 />} destructive onSelect={() => setConfirm({ type: "remove", member })}>
                      Remove
                    </MenuItem>
                  )}
                </Menu>
              ) : (
                <span className="w-7" />
              )}
            </li>
          );
        })}
      </ul>

      {invitations.length > 0 && (
        <section className="mt-10">
          <h2 className="heading mb-3 text-base">Pending invitations</h2>
          <ul className="divide-y divide-line border-y border-line">
            {invitations.map((invitation) => {
              const expired = new Date(invitation.expiresAt) < new Date();
              return (
                <li key={invitation.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-2 py-2.5">
                  <div className="min-w-0 flex-1 basis-44">
                    <p className="truncate font-medium">{invitation.email}</p>
                    <p className="text-xs text-ink-3">
                      {ROLE_INFO[invitation.role].label}, {expired ? <Badge tone="warning">Expired</Badge> : `valid until ${formatDate(invitation.expiresAt)}`}
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => void runAction(revokeInvitation({ ...target, id: invitation.id }), "Invitation withdrawn")}>
                    Withdraw
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mt-10">
        <h2 className="heading mb-3 text-base">What each role can do</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          {ROLES.map((item) => (
            <div key={item}>
              <dt className="font-medium">{ROLE_INFO[item].label}</dt>
              <dd className="text-ink-2">{ROLE_INFO[item].description}</dd>
            </div>
          ))}
        </dl>
      </section>

      {inviting && <InviteDialog mailReady={mailReady} onClose={() => setInviting(false)} />}
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm?.type === "leave" ? `Leave ${workspace.name}?` : confirm?.type === "transfer" ? `Make ${confirm.member.name} the owner?` : `Remove ${confirm?.type === "remove" ? confirm.member.name : ""}?`}
        description={
          confirm?.type === "leave"
            ? "You lose access right away. An admin can invite you again."
            : confirm?.type === "transfer"
              ? "You become an admin. Only the new owner can reverse this."
              : "They lose access right away. Projects they created stay in the workspace."
        }
        confirmLabel={confirm?.type === "leave" ? "Leave workspace" : confirm?.type === "transfer" ? "Transfer ownership" : "Remove member"}
        destructive
        onConfirm={async () => {
          if (!confirm) return;
          const action =
            confirm.type === "leave"
              ? leaveWorkspace(target)
              : confirm.type === "transfer"
                ? transferOwnership({ ...target, memberId: confirm.member.id })
                : removeMember({ ...target, memberId: confirm.member.id });
          return Boolean(await runAction(action));
        }}
      />
    </>
  );
}

function InviteDialog({ mailReady, onClose }: { mailReady: boolean; onClose: () => void }) {
  const { workspace, role } = useWorkspace();
  const { run, pending, error } = useAction(inviteMember);
  const [invited, setInvited] = useState<{ email: string; url: string; emailed: boolean } | null>(null);
  const [selected, setSelected] = useState<Role>("EDITOR");
  const submit = async (form: FormData) => {
    const email = String(form.get("email") ?? "").trim();
    const result = await run({ workspaceId: workspace.id, email, role: selected as "EDITOR" });
    if (result) setInvited({ email, ...result.data });
  };

  if (invited) {
    return (
      <Modal open onOpenChange={(open) => !open && onClose()} title={invited.emailed ? "Invitation sent" : "Invitation ready"} footer={<Button onClick={onClose}>Done</Button>}>
        <p className="mb-4 text-ink-2">
          {invited.emailed ? `${invited.email} has received an email. You can also send this link yourself.` : `Send this link to ${invited.email}. It only works for that address and is shown once.`}
        </p>
        <div className="flex gap-2">
          <Input aria-label="Invitation link" readOnly value={invited.url} onFocus={(event) => event.currentTarget.select()} />
          <CopyButton text={invited.url} variant="primary" className="h-9">
            Copy
          </CopyButton>
        </div>
      </Modal>
    );
  }
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title="Invite a member"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="invite" variant="primary" pending={pending}>
            {mailReady ? "Send invitation" : "Create invitation"}
          </Button>
        </>
      }
    >
      <form id="invite" onSubmit={onSubmit(submit)} className="grid gap-4" noValidate>
        <FormError>{error && !error.fields?.email ? error.message : null}</FormError>
        {!mailReady && <Notice>Email delivery is not configured, so you will get a link to pass on.</Notice>}
        <Field label="Email" error={error?.fields?.email}>
          {(control) => <Input {...control} name="email" type="email" autoFocus required />}
        </Field>
        <Field label="Role" hint={ROLE_INFO[selected].description}>
          {(control) => (
            <Select {...control} value={selected} onChange={(event) => setSelected(event.target.value as Role)}>
              {assignableRoles(role).map((option) => (
                <option key={option} value={option}>
                  {ROLE_INFO[option].label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </form>
    </Modal>
  );
}
