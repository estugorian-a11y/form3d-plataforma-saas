import { requireUser } from "@/server/auth/session";
import { authorizeProject } from "@/server/authz";
import { assertSameOrigin, readJson, route } from "@/server/http/route";
import { saveDocument, saveDocumentSchema } from "@/server/services/projects";

type Context = { params: Promise<{ id: string }> };

export const PUT = route<Context>(async (request, { params }) => {
  assertSameOrigin(request);
  const { id } = await params;
  const user = await requireUser();
  const actor = await authorizeProject(user.id, id, "project:edit");
  const input = saveDocumentSchema.parse(await readJson(request, 4 * 1024 * 1024));
  return Response.json(await saveDocument(actor, id, input));
});
