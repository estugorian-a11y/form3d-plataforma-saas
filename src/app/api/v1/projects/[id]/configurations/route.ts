import { configurationJson } from "@/server/http/api-v1";
import { readJson, route } from "@/server/http/route";
import { authenticateApiKey } from "@/server/services/api-keys";
import { createConfiguration, createConfigurationSchema, listConfigurations } from "@/server/services/configurations";

type Context = { params: Promise<{ id: string }> };

export const GET = route<Context>(async (request, { params }) => {
  const actor = await authenticateApiKey(request, "read");
  return Response.json({ data: (await listConfigurations(actor, (await params).id)).map(configurationJson) });
});

export const POST = route<Context>(async (request, { params }) => {
  const actor = await authenticateApiKey(request, "write");
  const input = createConfigurationSchema.parse(await readJson(request, 4 * 1024 * 1024));
  return Response.json({ data: configurationJson(await createConfiguration(actor, (await params).id, input)) }, { status: 201 });
});
