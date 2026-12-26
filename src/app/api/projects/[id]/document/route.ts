import { requireUser } from "@/server/auth/session";
import { authorizeProject } from "@/server/authz";
import { assertSameOrigin, readJson, route } from "@/server/http/route";
import { getProject, saveDocument, saveDocumentSchema } from "@/server/services/projects";

type Context = { params: Promise<{ id: string }> };

export const PUT = route<Context>(async (request, { params }) => {
  assertSameOrigin(request);
  const { id } = await params;
  const user = await requireUser();
  const actor = await authorizeProject(user.id, id, "project:edit");
  const input = saveDocumentSchema.parse(await readJson(request, 4 * 1024 * 1024));
  return Response.json(await saveDocument(actor, id, input));
});

/** The latest saved draft, used to resolve a conflict. */
export const GET = route<Context>(async (_request, { params }) => {
  const { id } = await params;
  const user = await requireUser();
  const { revision, document } = await getProject(await authorizeProject(user.id, id, "project:read"), id);
  return Response.json({ revision, document });
});
