"use client";

import { ExternalLink, Globe, Link2, Lock, Settings2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { buttonClass, IconButton } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy";
import { Badge, EmptyState } from "@/components/ui/feedback";
import type { listWorkspaceShares } from "@/server/services/share";
import { formatDate, formatNumber } from "@/utils/format";
import { Thumbnail } from "../projects/thumbnail";
import { useWorkspace } from "../shell/app-shell";
import { viewerUrl } from "./embed-code";
import { ShareDialog } from "./share-dialog";

type SharedLink = Awaited<ReturnType<typeof listWorkspaceShares>>[number];

export function SharedLinks({ links, origin }: { links: SharedLink[]; origin: string }) {
  const { base, can } = useWorkspace();
  const [managing, setManaging] = useState<SharedLink["project"] | null>(null);
  if (!links.length) {
    return (
      <EmptyState icon={<Link2 />} title="Nothing shared yet" action={<Link href={`${base}/projects`} className={buttonClass()}>Go to projects</Link>}>
        Create a link from a project to send it to a client or place it on your website. Every active link is listed here.
      </EmptyState>
    );
  }
  return (
    <>
      <ul className="divide-y divide-line border-y border-line">
        {links.map((link) => {
          const Icon = link.access === "PUBLIC" ? Globe : Lock;
          const url = viewerUrl(origin, link.token);
          const hidden = link.access === "PUBLIC" && link.project.status !== "PUBLISHED";
          const expired = link.expiresAt && new Date(link.expiresAt) < new Date();
          return (
            <li key={link.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <Thumbnail assetId={link.project.thumbnailAssetId} className="h-12 w-16 shrink-0 rounded-md" />
              <div className="min-w-0 flex-1 basis-52">
                <p className="truncate font-semibold">{link.project.name}</p>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
                  <span className="inline-flex items-center gap-1">
                    <Icon className="size-3" aria-hidden />
                    {link.name || (link.access === "PUBLIC" ? "Public link" : "Private link")}
                  </span>
                  <span>Created {formatDate(link.createdAt)}</span>
                  {link.hasPassword && <span>Password</span>}
                  {link.allowEmbed && <Badge>Embed</Badge>}
                  {expired && <Badge tone="danger">Expired</Badge>}
                  {hidden && !expired && <Badge tone="warning">Waiting for publish</Badge>}
                </p>
              </div>
              <span className="w-24 text-right text-ink-2">
                {formatNumber(link.views)} {link.views === 1 ? "view" : "views"}
              </span>
              <div className="flex items-center gap-1">
                <a href={url} target="_blank" rel="noreferrer" aria-label={`Open link to ${link.project.name}`} className={buttonClass({ variant: "ghost", size: "icon" }, "px-0")}>
                  <ExternalLink />
                </a>
                <CopyButton text={url}>Copy link</CopyButton>
                {can("share:manage") && (
                  <IconButton label={`Manage links of ${link.project.name}`} onClick={() => setManaging(link.project)}>
                    <Settings2 />
                  </IconButton>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {managing && <ShareDialog project={managing} published={managing.status === "PUBLISHED"} onClose={() => setManaging(null)} />}
    </>
  );
}

