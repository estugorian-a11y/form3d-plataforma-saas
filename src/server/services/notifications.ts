import "server-only";
import { after } from "next/server";
import { db } from "@/db/client";
import { readPreferences, type NotificationKey } from "@/lib/notifications";
import { can } from "@/lib/permissions";
import { appUrl } from "@/lib/env";
import type { Actor } from "../authz";
import { sendMail } from "../mail";

/** Runs after the response is sent when inside a request, and immediately otherwise (tests, scripts). */
function later(task: () => Promise<void>): void {
  const guarded = () => task().catch((error: unknown) => console.error("Background task failed", error));
  try {
    after(guarded);
  } catch {
    void guarded();
  }
}

/** Emails the members concerned, except whoever caused the event, respecting each person's preferences. */
export async function notifyWorkspace(
  actor: Actor,
  key: NotificationKey,
  message: { subject: string; body: string[]; projectId?: string },
): Promise<void> {
  later(async () => {
    const [members, project] = await Promise.all([
      db.workspaceMember.findMany({ where: { workspaceId: actor.workspaceId }, include: { user: true } }),
      message.projectId ? db.project.findUnique({ where: { id: message.projectId }, include: { members: true } }) : null,
    ]);
    const recipients = members.filter(({ user, role }) => {
      if (user.id === actor.userId || !readPreferences(user.notificationPreferences)[key]) return false;
      if (key === "memberJoined") return can(role, "members:manage");
      if (key === "shareCreated") return project?.ownerId === user.id;
      return project?.visibility === "WORKSPACE" || can(role, "project:read-all") || project?.ownerId === user.id || project?.members.some((m) => m.userId === user.id);
    });
    await Promise.all(
      recipients.map(({ user }) =>
        sendMail({
          to: user.email,
          subject: message.subject,
          body: message.body,
          action: message.projectId ? { label: "Open project", url: appUrl(`/editor/${message.projectId}`) } : undefined,
        }),
      ),
    );
  });
}
