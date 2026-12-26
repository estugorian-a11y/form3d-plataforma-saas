import { route } from "@/server/http/route";
import { getAnalytics, parseRange } from "@/server/services/analytics";
import { authenticateApiKey } from "@/server/services/api-keys";

export const GET = route(async (request) => {
  const actor = await authenticateApiKey(request, "read");
  const query = new URL(request.url).searchParams;
  return Response.json({ data: await getAnalytics(actor, parseRange(query.get("days")), query.get("project") ?? undefined) });
});
