import { modelJson } from "@/server/http/api-v1";
import { route } from "@/server/http/route";
import { authenticateApiKey } from "@/server/services/api-keys";
import { listModels } from "@/server/services/library";

export const GET = route(async (request) => {
  const actor = await authenticateApiKey(request, "read");
  return Response.json({ data: (await listModels(actor)).map(modelJson) });
});
