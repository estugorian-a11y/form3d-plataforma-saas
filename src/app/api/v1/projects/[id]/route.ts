import { projectJson } from "@/server/http/api-v1";
import { readJson, route } from "@/server/http/route";
import { authenticateApiKey } from "@/server/services/api-keys";
import { getProjectSummary, updateProject, updateProjectSchema } from "@/server/services/projects";

type Context = { params: Promise<{ id: string }> };

export const GET = route<Context>(async (request, { params }) => {
  const actor = await authenticateApiKey(request, "read");
  return Response.json({ data: projectJson(await getProjectSummary(actor, (await params).id)) });
});

export const PATCH = route<Context>(async (request, { params }) => {
  const actor = await authenticateApiKey(request, "write");
  const { name, description } = updateProjectSchema.parse(await readJson(request));
  return Response.json({ data: projectJson(await updateProject(actor, (await params).id, { name, description })) });
});
