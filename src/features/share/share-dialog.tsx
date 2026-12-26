"use client";

import { ChevronDown, ExternalLink, Globe, Lock, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Segmented, Switch } from "@/components/ui/controls";
import { CodeBlock, CopyButton } from "@/components/ui/copy";
import { Badge, ErrorState, Notice, Skeleton } from "@/components/ui/feedback";
import { Field, FormError, Input, Textarea } from "@/components/ui/field";
import { ConfirmDialog, Modal } from "@/components/ui/overlay";
import { toast } from "@/components/ui/toast";
import { call, onSubmit, runAction, useAction } from "@/hooks/use-action";
import type { ShareSummary } from "@/server/services/share";
import { cn } from "@/utils/cn";
import { formatDate } from "@/utils/format";
import { createShareLink, listShareLinks, publishProject, revokeShareLink, updateShareLink } from "../projects/actions";
import { iframeCode, scriptCode, viewerUrl } from "./embed-code";

interface Props {
  project: { id: string; name: string };
  published: boolean;
  onClose: () => void;
  onPublished?: () => void;
  /** Saves pending edits first, so a private link never shows an older draft. */
  beforeShare?: () => Promise<boolean>;
}

const KINDS = {
  PUBLIC: { icon: Globe, title: "Public link", text: "Anyone with the link. Shows the published version." },
  PRIVATE: { icon: Lock, title: "Private link", text: "Workspace members, or anyone with a password you set. Shows the current draft." },
} as const;

export function ShareDialog({ project, published: initiallyPublished, onClose, onPublished, beforeShare }: Props) {
  const [links, setLinks] = useState<ShareSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [published, setPublished] = useState(initiallyPublished);
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const fetchLinks = useCallback(() => call(listShareLinks({ projectId: project.id })), [project.id]);
  const receive = useCallback((result: Awaited<ReturnType<typeof fetchLinks>>) => {
    setFailed(!result.ok);
    if (result.ok) setLinks(result.data);
  }, []);
  useEffect(() => {
    let active = true;
    void fetchLinks().then((result) => active && receive(result));
    return () => {
      active = false;
    };
  }, [fetchLinks, receive]);

  const create = async (access: "PUBLIC" | "PRIVATE") => {
    setBusy(access);
    if (!beforeShare || (await beforeShare())) {
      const result = await runAction(createShareLink({ projectId: project.id, access }));
      if (result) {
        setLinks((current) => [result.data, ...(current ?? [])]);
        setExpanded(result.data.id);
        setAdding(false);
      }
    }
    setBusy(null);
  };
  const publish = async () => {
    setBusy("publish");
    if (!beforeShare || (await beforeShare())) {
      const result = await runAction(publishProject({ projectId: project.id }), "Published");
      if (result) {
        setPublished(true);
        onPublished?.();
      }
    }
    setBusy(null);
  };

  const hasPublic = links?.some((link) => link.access === "PUBLIC");
  return (
    <Modal open onOpenChange={(open) => !open && onClose()} title={`Share ${project.name}`} className="sm:w-[min(36rem,calc(100vw-2rem))]">
      {failed ? (
        <ErrorState title="Unable to load the links." onRetry={() => void fetchLinks().then(receive)} className="py-8" />
      ) : !links ? (
        <div role="status" aria-label="Loading links" className="grid gap-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {hasPublic && !published && (
            <Notice
              tone="warning"
              title="Not published yet"
              action={
                <Button size="sm" pending={busy === "publish"} onClick={publish}>
                  Publish now
                </Button>
              }
            >
              Public links show a notice until this project is published.
            </Notice>
          )}
          {links.length > 0 && (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {links.map((link) => (
                <LinkRow
                  key={link.id}
                  link={link}
                  projectName={project.name}
                  open={expanded === link.id}
                  onToggle={() => setExpanded(expanded === link.id ? null : link.id)}
                  onChange={(next) => setLinks((current) => current!.map((item) => (item.id === next.id ? next : item)))}
                  onRevoked={() => setLinks((current) => current!.filter((item) => item.id !== link.id))}
                />
              ))}
            </ul>
          )}
          {links.length === 0 || adding ? (
            <div className="grid gap-2.5">
              {(["PUBLIC", "PRIVATE"] as const).map((access) => {
                const { icon: Icon, title, text } = KINDS[access];
                return (
                  <div key={access} className="flex items-center gap-3.5 rounded-lg border border-line px-4 py-3.5">
                    <Icon className="size-4.5 shrink-0 text-ink-3" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{title}</p>
                      <p className="text-ink-2">{text}</p>
                    </div>
                    <Button pending={busy === access} disabled={busy !== null} onClick={() => create(access)} aria-label={`Create ${title.toLowerCase()}`}>
                      Create
                    </Button>
                  </div>
                );
              })}
            </div>
          ) : (
            <Button variant="ghost" className="justify-self-start" onClick={() => setAdding(true)}>
              <Plus />
              Add another link
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
}

const toDateInput = (value: Date | null) => (value ? new Date(value).toISOString().slice(0, 10) : "");

function LinkRow({ link, projectName, open, onToggle, onChange, onRevoked }: { link: ShareSummary; projectName: string; open: boolean; onToggle: () => void; onChange: (link: ShareSummary) => void; onRevoked: () => void }) {
  const { icon: Icon, title } = KINDS[link.access];
  const { run, pending, error } = useAction(updateShareLink);
  const [revoking, setRevoking] = useState(false);
  const [format, setFormat] = useState<"iframe" | "script">("script");
  const origin = window.location.origin;
  const url = viewerUrl(origin, link.token);
  const ids = { projectId: link.projectId, id: link.id };
  const label = link.name || title;

  const update = async (patch: Omit<Parameters<typeof updateShareLink>[0], "projectId" | "id">) => {
    const result = await run({ ...ids, ...patch });
    if (result) onChange(result.data);
    return Boolean(result);
  };
  const saveDetails = async (form: FormData) => {
    const text = (key: string) => String(form.get(key) ?? "");
    const password = text("password");
    const expires = text("expires");
    const saved = await update({
      name: text("name"),
      // The end of the chosen day, where the person is.
      expiresAt: expires ? new Date(`${expires}T23:59:59`) : null,
      ...(password ? { password } : {}),
      ...(form.has("domains") ? { allowedDomains: text("domains").split(/[\s,]+/).filter(Boolean) } : {}),
    });
    if (saved) toast("Link updated");
  };

  return (
    <li>
      <div className="flex items-center gap-2.5 py-2.5 pr-2.5 pl-4">
        <Icon className="size-4 shrink-0 text-ink-3" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{label}</p>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-3">
            {link.name ? title : `Created ${formatDate(link.createdAt)}`}
            {link.hasPassword && <span>Password</span>}
            {link.expiresAt && <span>{new Date(link.expiresAt) < new Date() ? "Expired" : `Until ${formatDate(link.expiresAt)}`}</span>}
            {link.allowEmbed && <Badge>Embed</Badge>}
          </p>
        </div>
        <a href={url} target="_blank" rel="noreferrer" aria-label={`Open ${label}`} className={buttonClass({ variant: "ghost", size: "icon" }, "px-0")}>
          <ExternalLink />
        </a>
        <CopyButton text={url} variant="primary">
          Copy link
        </CopyButton>
        <Button variant="ghost" size="icon" className="px-0" aria-expanded={open} aria-label={`Settings of ${label}`} onClick={onToggle}>
          <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
        </Button>
      </div>
      {open && (
        <form onSubmit={onSubmit(saveDetails)} className="grid animate-fade-in grid-cols-[minmax(0,1fr)] gap-5 border-t border-line px-4 py-4">
          <FormError>{error?.message}</FormError>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field label="Name" hint="Only your team sees this.">
              {(control) => <Input {...control} name="name" defaultValue={link.name} maxLength={80} placeholder="Trade fair" />}
            </Field>
            <Field label="Expires">{(control) => <Input {...control} name="expires" type="date" defaultValue={toDateInput(link.expiresAt)} />}</Field>
          </div>
          <Field
            label="Password"
            hint={
              link.hasPassword ? (
                <button type="button" className="underline underline-offset-2 hover:text-ink" onClick={() => update({ password: "" })}>
                  Remove password
                </button>
              ) : link.access === "PRIVATE" ? (
                "Without one, only members of this workspace can open the link."
              ) : (
                "Optional. Embeds do not work with a password."
              )
            }
          >
            {(control) => <Input {...control} name="password" type="text" autoComplete="off" maxLength={100} placeholder={link.hasPassword ? "Enter a new password to change it" : "No password"} />}
          </Field>
          <fieldset className="grid gap-3">
            <legend className="mb-2 font-medium">Visitors can</legend>
            <Toggle label="Change materials and colours" checked={link.allowMaterials} onChange={(allowMaterials) => update({ allowMaterials })} />
            <Toggle label="Change dimensions and options" checked={link.allowOptions} onChange={(allowOptions) => update({ allowOptions })} />
          </fieldset>
          {link.access === "PUBLIC" && (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 border-t border-line pt-4">
              <Toggle label="Embed on a website" checked={link.allowEmbed} onChange={(allowEmbed) => update({ allowEmbed })} />
              {link.allowEmbed && (
                <>
                  <Field label="Allowed domains" hint="One per line, for example example.com or *.example.com. Leave empty to allow any site.">
                    {(control) => <Textarea {...control} name="domains" defaultValue={link.allowedDomains.join("\n")} rows={2} className="min-h-16" />}
                  </Field>
                  <Segmented
                    label="Embed format"
                    value={format}
                    onChange={setFormat}
                    options={[
                      { value: "script", label: "JavaScript" },
                      { value: "iframe", label: "Iframe" },
                    ]}
                  />
                  <CodeBlock label="Embed code" code={(format === "script" ? scriptCode : iframeCode)(origin, link.token, projectName)} />
                </>
              )}
            </div>
          )}
          <div className="flex justify-between gap-2">
            <Button variant="ghost" className="text-danger hover:text-danger" onClick={() => setRevoking(true)}>
              Revoke link
            </Button>
            <Button type="submit" pending={pending}>
              Save settings
            </Button>
          </div>
        </form>
      )}
      <ConfirmDialog
        open={revoking}
        onOpenChange={setRevoking}
        title="Revoke this link?"
        description="It stops working everywhere, including sites that embed it. This cannot be undone."
        confirmLabel="Revoke link"
        destructive
        onConfirm={async () => {
          if (!(await runAction(revokeShareLink(ids), "Link revoked"))) return false;
          onRevoked();
        }}
      />
    </li>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4">
      {label}
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}
