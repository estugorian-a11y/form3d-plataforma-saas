"use client";

import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Segmented } from "@/components/ui/controls";
import type { ActivityItem, ActivityType } from "@/server/services/activity";
import { formatRelative } from "@/utils/format";

const VERBS: Record<ActivityType, string> = {
  "project.created": "created",
  "project.duplicated": "duplicated",
  "project.published": "published",
  "project.unpublished": "unpublished",
  "project.archived": "archived",
  "project.restored": "restored",
  "project.deleted": "deleted",
  "version.saved": "saved",
  "version.restored": "restored",
  "configuration.saved": "saved variant",
  "configuration.updated": "updated variant",
  "share.created": "created a link to",
  "share.revoked": "revoked a link to",
  "model.added": "added model",
  "model.updated": "updated model",
  "member.invited": "invited",
  "member.joined": "joined as",
  "member.removed": "removed",
};

export function ActivityFeed({ items, userId }: { items: ActivityItem[]; userId: string }) {
  const [scope, setScope] = useState<"all" | "mine">("all");
  const visible = items.filter((item) => scope === "all" || item.userId === userId).slice(0, 8);
  return (
    <section aria-labelledby="activity">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="activity" className="heading text-base">
          Activity
        </h2>
        <Segmented
          label="Whose activity"
          size="sm"
          value={scope}
          onChange={setScope}
          options={[
            { value: "all", label: "Team" },
            { value: "mine", label: "You" },
          ]}
        />
      </div>
      {visible.length ? (
        <ol className="grid gap-3.5">
          {visible.map((item) => {
            const live = item.projectId && item.type !== "project.archived";
            return (
              <li key={item.id} className="flex gap-2.5">
                <Avatar name={item.who} className="mt-0.5 size-6" />
                <p className="min-w-0 text-ink-2">
                  <span className="font-medium text-ink">{item.userId === userId ? "You" : item.who}</span> {item.type === "member.joined" ? "joined the workspace" : VERBS[item.type]}{" "}
                  {item.type !== "member.joined" &&
                    (live ? (
                      <Link href={`/editor/${item.projectId}`} className="font-medium text-ink underline-offset-2 hover:underline">
                        {item.subject}
                      </Link>
                    ) : (
                      <span className="font-medium text-ink">{item.subject}</span>
                    ))}
                  <span className="block text-xs text-ink-3" suppressHydrationWarning>
                    {formatRelative(item.at)}
                  </span>
                </p>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-ink-3">{scope === "mine" ? "You have not made any changes yet." : "Changes by you and your team will appear here."}</p>
      )}
    </section>
  );
}
