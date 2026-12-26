import { requireUser } from "@/server/auth/session";
import { authorizeProject } from "@/server/authz";
import { route } from "@/server/http/route";
import { readThumbnail } from "@/server/http/thumbnail";
import { setConfigurationThumbnail } from "@/server/services/configurations";
import { setProjectThumbnail } from "@/server/services/projects";

type Context = { params: Promise<{ id: string }> };

/** Replaces the image of a project, or of one of its configurations with `?configuration=`. */
export const PUT = route<Context>(async (request, { params }) => {
  const { id } = await params;
  const user = await requireUser();
  const actor = await authorizeProject(user.id, id, "project:edit");
  const bytes = await readThumbnail(request);
  const configuration = new URL(request.url).searchParams.get("configuration");
  const assetId = configuration ? await setConfigurationThumbnail(actor, id, configuration, bytes) : await setProjectThumbnail(actor, id, bytes);
  return Response.json({ assetId });
});
