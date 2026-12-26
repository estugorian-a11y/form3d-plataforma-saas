import { projectJson } from "@/server/http/api-v1";
import { readJson, route } from "@/server/http/route";
import { authenticateApiKey } from "@/server/services/api-keys";
import { createProject, createProjectSchema, getProjectSummary, listProjects } from "@/server/services/projects";

export const GET = route(async (request) => {
  const actor = await authenticateApiKey(request, "read");
  const search = new URL(request.url).searchParams.get("search") ?? undefined;
  return Response.json({ data: (await listProjects(actor, { search })).map(projectJson) });
});

export const POST = route(async (request) => {
  const actor = await authenticateApiKey(request, "write");
  const body = (await readJson(request, 4 * 1024 * 1024)) as Record<string, unknown> | null;
  const { id } = await createProject(actor, createProjectSchema.parse({ ...body, templateId: body?.template }));
  return Response.json({ data: projectJson(await getProjectSummary(actor, id)) }, { status: 201 });
});
