import { clearMessages, listMessages } from "@/server/messages";
import { ownerRoute } from "@/server/route";

export const GET = ownerRoute(async () => Response.json({ messages: await listMessages(50) }));

export const DELETE = ownerRoute(async () => {
  await clearMessages();
  return new Response(null, { status: 204 });
});
