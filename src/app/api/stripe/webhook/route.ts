import { applyWebhook, readWebhook } from "@/server/billing";
import { route } from "@/server/http/route";

export const POST = route(async (request) => {
  await applyWebhook(readWebhook(await request.text(), request.headers.get("stripe-signature")));
  return Response.json({ received: true });
});
