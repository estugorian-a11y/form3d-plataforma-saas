"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Segmented, Switch } from "@/components/ui/controls";
import { Field, FormError, Input, Select } from "@/components/ui/field";
import { ConfirmDialog } from "@/components/ui/overlay";
import { toast } from "@/components/ui/toast";
import { onSubmit, runAction, useAction } from "@/hooks/use-action";
import { NOTIFICATIONS, type NotificationKey, type NotificationPreferences } from "@/lib/notifications";
import { formatRelative } from "@/utils/format";
import { changePassword, revokeSession, updateNotifications, updateProfile } from "../account/actions";
import { UNIT_LABELS, UNITS, type LengthUnit } from "../scene/units";
import { useWorkspace } from "../shell/app-shell";
import { deleteWorkspace, updateWorkspace } from "../workspace/actions";

type Theme = "light" | "dark" | "system";
const text = (form: FormData, key: string) => String(form.get(key) ?? "");

const UnitSelect = ({ id, name, defaultValue, disabled }: { id: string; name: string; defaultValue: LengthUnit; disabled?: boolean }) => (
  <Select id={id} name={name} defaultValue={defaultValue} disabled={disabled}>
    {UNITS.map((unit) => (
      <option key={unit} value={unit}>
        {UNIT_LABELS[unit]}
      </option>
    ))}
  </Select>
);

export function ProfileForm({ user }: { user: { name: string; email: string; theme: Theme; unit: LengthUnit } }) {
  const { run, pending, error } = useAction(updateProfile);
  const [theme, setTheme] = useState(user.theme);
  const submit = async (form: FormData) => {
    if (await run({ name: text(form, "name"), theme, unit: text(form, "unit") as LengthUnit })) toast("Profile saved");
  };
  return (
    <form onSubmit={onSubmit(submit)} className="grid max-w-md gap-5">
      <FormError>{error && !error.fields ? error.message : null}</FormError>
      <Field label="Name" error={error?.fields?.name}>
        {(control) => <Input {...control} name="name" defaultValue={user.name} maxLength={80} autoComplete="name" required />}
      </Field>
      <Field label="Email" hint="Used to sign in. It cannot be changed here.">
        {(control) => <Input {...control} value={user.email} readOnly disabled />}
      </Field>
      <div className="grid gap-1.5">
        <span className="font-medium">Theme</span>
        <Segmented
          label="Theme"
          value={theme}
          onChange={(next) => {
            setTheme(next);
            document.documentElement.dataset.theme = next;
          }}
          options={[
            { value: "system", label: "System" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
        />
      </div>
      <Field label="Units" hint="How lengths are shown to you. Designs are not converted.">
        {(control) => <UnitSelect id={control.id} name="unit" defaultValue={user.unit} />}
      </Field>
      <Button type="submit" variant="primary" pending={pending} className="justify-self-start">
        Save profile
      </Button>
    </form>
  );
}

export function WorkspaceForm({ workspace }: { workspace: { name: string; slug: string; industry: string; unit: LengthUnit } }) {
  const { workspace: current, can } = useWorkspace();
  const { run, pending, error } = useAction(updateWorkspace);
  const editable = can("workspace:update");
  const submit = async (form: FormData) => {
    if (await run({ workspaceId: current.id, name: text(form, "name"), industry: text(form, "industry"), unit: text(form, "unit") as LengthUnit })) toast("Workspace saved");
  };
  return (
    <form onSubmit={onSubmit(submit)} className="grid max-w-md gap-5">
      <FormError>{error && !error.fields ? error.message : null}</FormError>
      <Field label="Name" error={error?.fields?.name}>
        {(control) => <Input {...control} name="name" defaultValue={workspace.name} maxLength={80} required disabled={!editable} />}
      </Field>
      <Field label="Address" hint="Stays the same when you rename the workspace, so existing links keep working.">
        {(control) => <Input {...control} value={`/w/${workspace.slug}`} readOnly disabled />}
      </Field>
      <Field label="Industry">{(control) => <Input {...control} name="industry" defaultValue={workspace.industry} maxLength={80} disabled={!editable} />}</Field>
      <Field label="Units for customers" hint="Shown on shared links and embeds, and in version history.">
        {(control) => <UnitSelect id={control.id} name="unit" defaultValue={workspace.unit} disabled={!editable} />}
      </Field>
      {editable && (
        <Button type="submit" variant="primary" pending={pending} className="justify-self-start">
          Save workspace
        </Button>
      )}
    </form>
  );
}

export function DeleteWorkspace() {
  const { workspace } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  return (
    <>
      <Button className="text-danger" onClick={() => setOpen(true)}>
        Delete workspace
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Delete ${workspace.name}?`}
        description="Every project, model, file, link and statistic in it is deleted for everyone. This cannot be undone."
        confirmLabel="Delete workspace"
        destructive
        disabled={confirmation.trim() !== workspace.name}
        onConfirm={async () => Boolean(await runAction(deleteWorkspace({ workspaceId: workspace.id, confirmation })))}
      >
        <Field label={`Type ${workspace.name} to confirm`}>{(control) => <Input {...control} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off" />}</Field>
      </ConfirmDialog>
    </>
  );
}

export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const { run, pending, error } = useAction(changePassword);
  const [version, setVersion] = useState(0);
  const submit = async (form: FormData) => {
    if (await run({ current: text(form, "current"), next: text(form, "next") })) {
      toast("Password saved. Other devices were signed out.");
      setVersion(version + 1);
    }
  };
  return (
    <form key={version} onSubmit={onSubmit(submit)} className="grid max-w-md gap-5">
      <FormError>{error && !error.fields ? error.message : null}</FormError>
      {hasPassword && (
        <Field label="Current password" error={error?.fields?.current}>
          {(control) => <Input {...control} name="current" type="password" autoComplete="current-password" required />}
        </Field>
      )}
      <Field label="New password" hint="At least 10 characters." error={error?.fields?.next}>
        {(control) => <Input {...control} name="next" type="password" autoComplete="new-password" required />}
      </Field>
      <Button type="submit" pending={pending} className="justify-self-start">
        {hasPassword ? "Change password" : "Set password"}
      </Button>
    </form>
  );
}

/** A readable name for a user agent. Order matters: Edge and Chrome both mention Safari. */
function describeDevice(agent: string): string {
  const browser = [["Edg/", "Edge"], ["OPR/", "Opera"], ["Firefox/", "Firefox"], ["Chrome/", "Chrome"], ["Safari/", "Safari"]].find(([token]) => agent.includes(token!))?.[1] ?? "Browser";
  const system = [["iPhone", "iPhone"], ["iPad", "iPad"], ["Android", "Android"], ["Mac OS X", "Mac"], ["Windows", "Windows"], ["Linux", "Linux"]].find(([token]) => agent.includes(token!))?.[1];
  return system ? `${browser} on ${system}` : browser;
}

export function SessionList({ sessions }: { sessions: { id: string; userAgent: string; lastSeenAt: Date; current: boolean }[] }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {sessions.map((session) => (
        <li key={session.id} className="flex items-center gap-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{describeDevice(session.userAgent)}</p>
            <p className="text-xs text-ink-3" suppressHydrationWarning>
              {session.current ? "This device" : `Active ${formatRelative(session.lastSeenAt)}`}
            </p>
          </div>
          {!session.current && (
            <Button size="sm" onClick={() => void runAction(revokeSession({ id: session.id }), "Device signed out")}>
              Sign out
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function NotificationForm({ preferences }: { preferences: NotificationPreferences }) {
  const [values, setValues] = useState(preferences);
  const toggle = async (key: NotificationKey, value: boolean) => {
    const next = { ...values, [key]: value };
    setValues(next);
    if (!(await runAction(updateNotifications(next)))) setValues(values);
  };
  return (
    <ul className="divide-y divide-line border-y border-line">
      {(Object.keys(NOTIFICATIONS) as NotificationKey[]).map((key) => (
        <li key={key}>
          <label className="flex items-center justify-between gap-6 py-3.5">
            <span>
              <span className="block font-medium">{NOTIFICATIONS[key].label}</span>
              <span className="text-ink-3">{NOTIFICATIONS[key].description}</span>
            </span>
            <Switch checked={values[key]} onCheckedChange={(value) => void toggle(key, value)} />
          </label>
        </li>
      ))}
    </ul>
  );
}
