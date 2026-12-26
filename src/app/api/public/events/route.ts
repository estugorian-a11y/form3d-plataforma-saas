import { db } from "@/db/client";
import { readJson, route } from "@/server/http/route";
import { getSessionUser } from "@/server/auth/session";
import { clientIp } from "@/server/auth";
import { rateLimit } from "@/server/rate-limit";
import { publicEventSchema, recordEvent, visitorHash } from "@/server/services/analytics";
import { findActiveLink } from "@/server/services/share";

/** Usage events from the public viewer. Always answers 204, so it reveals nothing about a link. */
export const POST = route(async (request) => {
  const event = publicEventSchema.parse(await readJson(request, 4096));
  const visitor = visitorHash(await clientIp(), request.headers.get("user-agent") ?? "");
  await rateLimit(`events:${visitor}`, 240, 60);
  const link = await findActiveLink(event.token);
  if (link) {
    // People reviewing their own product would distort the numbers.
    const user = await getSessionUser();
    const member = user && (await db.workspaceMember.count({ where: { workspaceId: link.workspaceId, userId: user.id } }));
    if (!member) await recordEvent(link, event, visitor);
  }
  return new Response(null, { status: 204 });
});
